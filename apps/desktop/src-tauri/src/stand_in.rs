//! A server of the tests. It answers each request, and keeps its text.

use std::sync::{Arc, Mutex, PoisonError};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::{Notify, Semaphore};
use uuid::Uuid;

use crate::server::Server;

pub struct StandIn {
    port: u16,
    requests: Arc<Mutex<Vec<String>>>,
    arrived: Arc<Notify>,
    answers: Arc<Semaphore>,
}

impl StandIn {
    pub async fn start<Answer: AsRef<[u8]> + Send + 'static>(
        answer: impl Fn(&str) -> Answer + Send + 'static,
    ) -> Self {
        let stand_in = Self::start_slow(answer).await;

        stand_in.answer();

        stand_in
    }

    /// Starts a server that answers nothing until `answer` runs.
    pub async fn start_slow<Answer: AsRef<[u8]> + Send + 'static>(
        answer: impl Fn(&str) -> Answer + Send + 'static,
    ) -> Self {
        Self::listen(answer, |_| true).await
    }

    /// Starts a server that answers nothing at one path until `answer` runs, and every other request at once.
    pub async fn start_slow_at<Answer: AsRef<[u8]> + Send + 'static>(
        path: &'static str,
        answer: impl Fn(&str) -> Answer + Send + 'static,
    ) -> Self {
        Self::listen(answer, move |request| {
            request.split_whitespace().nth(1) == Some(path)
        })
        .await
    }

    async fn listen<Answer: AsRef<[u8]> + Send + 'static>(
        answer: impl Fn(&str) -> Answer + Send + 'static,
        is_slow: impl Fn(&str) -> bool + Send + 'static,
    ) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("binds a port");

        let port = listener.local_addr().expect("reads the port").port();
        let requests = Arc::new(Mutex::new(Vec::new()));
        let kept = Arc::clone(&requests);
        let arrived = Arc::new(Notify::new());
        let notify = Arc::clone(&arrived);
        let answers = Arc::new(Semaphore::new(0));
        let released = Arc::clone(&answers);

        tokio::spawn(async move {
            while let Ok((mut connection, _)) = listener.accept().await {
                let mut request = vec![0; 4096];
                let length = connection.read(&mut request).await.expect("reads");
                let text = String::from_utf8_lossy(&request[..length]).into_owned();

                kept.lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .push(text.clone());
                notify.notify_one();

                let written = answer(&text);
                let released = is_slow(&text).then(|| Arc::clone(&released));

                tokio::spawn(async move {
                    if let Some(released) = released {
                        let _released = released.acquire().await.expect("waits");
                    }

                    connection
                        .write_all(written.as_ref())
                        .await
                        .expect("answers");
                });
            }
        });

        Self {
            port,
            requests,
            arrived,
            answers,
        }
    }

    pub fn answer(&self) {
        self.answers.add_permits(1);
    }

    pub async fn wait_for_request(&self) {
        self.arrived.notified().await;
    }

    /// The same port gives the same server.
    pub fn name_server(port: u16) -> Server {
        let address = format!("http://127.0.0.1:{port}");

        let mut server = Server::new(address.parse().expect("parses the address"), None);

        server.id = Uuid::from_u128(port.into());

        server
    }

    pub const fn port(&self) -> u16 {
        self.port
    }

    pub fn server(&self) -> Server {
        Self::name_server(self.port)
    }

    pub fn requests(&self) -> Vec<String> {
        self.requests
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

/// Writes an answer of HTTP. The status can carry headers after it.
pub fn write_answer(status: &str, body: &str) -> String {
    format!(
        "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
        body.len()
    )
}

/// Writes an answer whose connection ends before its body does.
pub fn break_off(body: &str) -> String {
    format!("HTTP/1.1 200 OK\r\ncontent-length: 4096\r\nconnection: close\r\n\r\n{body}")
}

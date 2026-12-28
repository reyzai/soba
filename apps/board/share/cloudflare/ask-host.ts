import { once } from 'node:events';
import { IncomingMessage } from 'node:http';
import { request as createRequest } from 'node:https';
import { z } from 'zod';

import { UnavailableError } from '#share/unavailable-error.ts';

// A host without an answer would hold the command longer than its time limit.
const ANSWER_TIME_MS = 10_000;

const DNS_ADDRESS = 'https://cloudflare-dns.com/dns-query';
const A_RECORD = 1;

const RECORD = z.object({ data: z.string(), type: z.number() });
const RESPONSE = z.tuple([z.instanceof(IncomingMessage)]);
const DNS_ANSWER = z.object({ Answer: z.array(RECORD).default([]) });

interface HostRequest {
  readonly headers?: Readonly<Record<string, string>>;
  readonly method: 'GET' | 'HEAD';
}

type HostAnswer = Pick<Response, 'headers' | 'status'>;

// Sends a request to the root of a host, and follows no redirect.
export type AskHost = (host: string, request: HostRequest) => Promise<HostAnswer>;

// Finds the host as every program of this computer does.
export async function askHost(host: string, request: HostRequest): Promise<HostAnswer> {
  try {
    return await fetch(`https://${host}/`, {
      ...request,
      redirect: 'manual',
      signal: AbortSignal.timeout(ANSWER_TIME_MS),
    });
  } catch (error) {
    throw new UnavailableError(`https://${host} gives no answer.`, { cause: error });
  }
}

async function fetchDnsAnswer(host: string): Promise<z.infer<typeof DNS_ANSWER>> {
  try {
    const response = await fetch(`${DNS_ADDRESS}?name=${host}&type=A`, {
      headers: { accept: 'application/dns-json' },
      redirect: 'error',
      signal: AbortSignal.timeout(ANSWER_TIME_MS),
    });

    if (!response.ok) {
      throw new Error(`${DNS_ADDRESS} answered ${response.status}.`);
    }

    return DNS_ANSWER.parse(await response.json());
  } catch (error) {
    throw new UnavailableError(
      `This computer does not reach ${host}. The DNS of Cloudflare gives no answer either, so Soba cannot say which side is late.`,
      { cause: error },
    );
  }
}

async function findPublicAddress(host: string): Promise<string> {
  const { Answer: records } = await fetchDnsAnswer(host);
  const address = records.find(({ type }) => type === A_RECORD)?.data;

  if (address === undefined) {
    throw new UnavailableError(`${host} has no address in the DNS of Cloudflare yet.`);
  }

  return address;
}

function toHostAnswer({ headersDistinct, statusCode = 0 }: IncomingMessage): HostAnswer {
  const pairs = Object.entries(headersDistinct).flatMap(([name, values = []]) =>
    values.map((value): [string, string] => [name, value]),
  );

  return { headers: new Headers(pairs), status: statusCode };
}

/*
 * Takes the address of the host from the DNS of Cloudflare, because the one of this computer can have an old one. The
 * certificate must still be for the name of the host.
 */
export async function askHostAtCloudflare(
  host: string,
  { headers, method }: HostRequest,
): Promise<HostAnswer> {
  const address = await findPublicAddress(host);

  const request = createRequest({
    headers: { ...headers, host },
    host: address,
    method,
    path: '/',
    servername: host,
    signal: AbortSignal.timeout(ANSWER_TIME_MS),
  });

  request.end();

  try {
    const [response] = RESPONSE.parse(await once(request, 'response'));

    response.destroy();

    return toHostAnswer(response);
  } catch (error) {
    throw new UnavailableError(
      `Cloudflare does not answer for ${host} yet. A new certificate can take some minutes.`,
      { cause: error },
    );
  }
}

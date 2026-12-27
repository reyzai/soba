import { startTransition, useEffect, useEffectEvent, useState } from 'react';

// What the server says once the component is on the page. Undefined until then.
export function useFetch<Answer>(ask: () => Promise<Answer>): Answer | undefined {
  const [answer, setAnswer] = useState<Answer>();
  const askServer = useEffectEvent(ask);

  useEffect(() => {
    let isMounted = true;

    startTransition(async () => {
      const latest = await askServer();

      if (isMounted) {
        setAnswer(() => latest);
      }
    });

    return (): void => {
      isMounted = false;
    };
  }, []);

  return answer;
}

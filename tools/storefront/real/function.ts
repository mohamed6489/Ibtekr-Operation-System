// One Edge Function as the host runs it: its own index.ts, untouched, with EdgeRuntime there and a port that is the
// harness's. What it asks of anybody outside this machine goes to the harness, which writes it down and answers; Deno
// itself refuses the rest (--allow-net=127.0.0.1).
const home = Deno.env.get('REAL_HOME') ?? '';
const listen = Deno.serve.bind(Deno);
const ask = globalThis.fetch;
const scope = globalThis as unknown as Record<string, unknown>;

scope.EdgeRuntime = { waitUntil: (work: Promise<unknown>) => void work.catch((error) => console.error(error)) };
scope.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname === '127.0.0.1') return ask(request);
  const headers = {
    'content-type': request.headers.get('content-type') ?? '',
    'x-outside': url.href,
    'x-outside-method': request.method,
  };
  return ask(home + '/outside', { method: 'POST', headers, body: await request.text() });
};
(Deno as unknown as Record<string, unknown>).serve = (...given: unknown[]) => {
  const handler = given.find((one) => typeof one === 'function') as Deno.ServeHandler;
  const onListen = ({ port }: Deno.NetAddr) => console.log('REAL_PORT ' + port);
  return listen({ port: 0, hostname: '127.0.0.1', onListen }, handler);
};
// the shop that started this one is gone when its end of stdin is: a run that was stopped leaves nothing behind
void Deno.stdin.readable.pipeTo(new WritableStream()).finally(() => Deno.exit());
await import(Deno.args[0]);

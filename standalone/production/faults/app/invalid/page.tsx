export function load() {
  throw new Response('PRIVATE_FAILURE', {status:409, headers:{'x-note':'x'.repeat(70000)}})
}
export default function Invalid() { return <h1>Unexpected success</h1> }

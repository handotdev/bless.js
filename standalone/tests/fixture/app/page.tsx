export default function Home() {
  return <main>
    <h1>Record greetings</h1>
    <form action="/hello/House" method="get">
      <label>Message <input name="note" /></label>
      <button>Send greeting</button>
    </form>
  </main>
}

export function RecordRow({ title }: { title: string }) {
  return (
    <li>
      <span>{title}</span>
      <form method="post">
        <input type="hidden" name="title" value={title} />
        <button name="intent" value="remove">Remove</button>
      </form>
    </li>
  )
}

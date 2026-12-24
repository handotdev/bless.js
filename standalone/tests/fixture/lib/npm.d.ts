// Both packages in this fixture ship JavaScript without declarations.
declare module "jsesc" {
  export default function escape(input: string, options: { json: boolean }): string
}
declare module "ms" {
  export default function milliseconds(input: string): number
}

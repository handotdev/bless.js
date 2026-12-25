/// <reference path="./css.d.ts" />
import type { ComponentPropsWithRef, ReactElement } from 'react'

declare global {
  /** Compile-time constants. Read individual fields directly. */
  interface ImportMetaEnv {
    readonly MODE: string
    readonly DEV: boolean
    readonly PROD: boolean
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv
  }
}

export type LoadContext<Key extends string = never, Rest extends string = never> = {
  params: Readonly<Record<Key, string> & Record<Rest, string[]>>
  request: Request
  headers: Headers
  /** Per-document script nonce on an uncached streaming page. */
  nonce?: string
  /** Server-generated when JSON access logs are enabled. Absent for shared loader work. */
  requestId?: string
}
/** A same-origin POST from a standard HTML form. Repeated names are preserved. */
export type ActionContext<Key extends string = never, Rest extends string = never> = LoadContext<Key, Rest> & {
  formData: URLSearchParams
}
/** Use with export const multipart = true. Files and repeated fields retain their order. */
export type MultipartActionContext<Key extends string = never, Rest extends string = never> = LoadContext<Key, Rest> & {
  formData: FormData
}
export type ErrorPageProps = {
  data: { status: number; title: string; detail: string }
}
type PageFunction = (...args: never[]) => unknown
export type PageProps<Loader extends PageFunction | undefined = undefined, Action extends PageFunction = never> = {
  data: Loader extends PageFunction ? Awaited<ReturnType<Loader>> : null
} & ([Action] extends [never] ? {} : {
  /** Present only on the response to a form that needs correction. */
  actionData?: Exclude<Awaited<ReturnType<Action>>, void | Response>
  pending: boolean
})
export function Link(props: ComponentPropsWithRef<'a'> & { href: string }): ReactElement
/** False while rendering HTML or hydrating this component, true once interactive. */
export function useHydrated(): boolean

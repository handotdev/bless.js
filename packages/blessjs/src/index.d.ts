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
}
export type ErrorPageProps = {
  data: { status: number; title: string; detail: string }
}
export type PageProps<Loader extends (...args: never[]) => unknown> = {
  data: Awaited<ReturnType<Loader>>
}
export function Link(props: ComponentPropsWithRef<'a'> & { href: string }): ReactElement

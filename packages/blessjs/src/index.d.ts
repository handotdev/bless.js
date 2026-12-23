/// <reference path="./css.d.ts" />
import type { ComponentPropsWithRef, ReactElement } from 'react'

export type LoadContext<Key extends string = never> = {
  params: Readonly<Record<Key, string>>
  request: Request
  headers: Headers
}
export type PageProps<Loader extends (...args: never[]) => unknown> = {
  data: Awaited<ReturnType<Loader>>
}
export function Link(props: ComponentPropsWithRef<'a'> & { href: string }): ReactElement

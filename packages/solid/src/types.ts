import type { LayoutCallbackReturn, Page, PageHandler, PageProps, SharedPageProps } from '@inertiajs/core'
import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'

export interface SolidRenderDescriptor {
  component: SolidComponent
  props?: Record<string, any>
  children?: SolidRenderDescriptor[]
}

export interface SolidRenderHelper {
  (
    component: SolidComponent,
    props?: Record<string, any>,
    children?: SolidRenderDescriptor | SolidRenderDescriptor[],
  ): SolidRenderDescriptor
  (component: SolidComponent, children?: SolidRenderDescriptor | SolidRenderDescriptor[]): SolidRenderDescriptor
}

export type LayoutRenderFunction = (h: SolidRenderHelper, page: SolidRenderDescriptor) => SolidRenderDescriptor
export type LayoutFunction = (page: () => JSX.Element) => JSX.Element
export type LayoutCallback = (props: SharedPageProps) => LayoutCallbackReturn<Component<any>>
export type LayoutComponent = Component<{ children?: JSX.Element; [key: string]: any }>

export type SolidComponent<P extends Record<string, any> = any> = Component<P> & {
  /**
   * Persistent layout(s) for this page.
   *
   * **Note:** A bare 1-arg arrow-function layout component receives a dual
   * callable/props proxy (`typeof props === 'function'`). If the layout passes
   * `props` into Solid 2.0's `merge(..., props)` or `omit(props, ...)`, wrap it
   * in an array (`Page.layout = [MyLayout]`) or declare it with `function` so it
   * receives a plain-object props proxy.
   */
  layout?:
    | LayoutComponent
    | LayoutComponent[]
    | LayoutFunction
    | LayoutRenderFunction
    | LayoutCallback
    | Record<string, any>
}

export type SolidPageHandlerArgs = Parameters<PageHandler<SolidComponent>>[0]

export type SolidPage<TPageProps extends PageProps = PageProps> = Omit<Page<TPageProps & SharedPageProps>, 'props'> & {
  props: Page<TPageProps & SharedPageProps>['props'] & {
    [key: string]: any
  }
}

// oxlint-disable-next-line typescript/no-empty-object-type
export type SolidInertiaAppConfig = {}

/**
 * 对 `lucide-react` 的模块扩充：给 `LucideProps` 补上 `title` 属性，图标可以带提示文字。
 * 这个包自己的属性类型里没有声明它。
 */
export {}

declare module 'lucide-react' {
  interface LucideProps {
    title?: string
  }
}

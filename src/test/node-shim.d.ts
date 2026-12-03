// 测试专用：仓库未安装 @types/node，这里只声明金标准测试用到的两个 Node API。
// 仅用于 `*.test.ts` 读取 public/data 下的模型资产，不参与应用运行时。
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string
}

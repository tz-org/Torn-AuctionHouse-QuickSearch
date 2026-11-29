# 自托管字体

`vite build` 会把本目录原样复制到产物根目录，`@font-face` 定义在 `src/styles/theme.css`。
只取 latin 子集（各约 31 KB），中文回落系统黑体，避免为几十个汉字背上几 MB 字库。

| 文件 | 字体 | 上游 | 许可 |
| --- | --- | --- | --- |
| `outfit-latin.woff2` | Outfit，wght 100–900 可变 | fonts.google.com/specimen/Outfit | SIL Open Font License 1.1 |
| `jetbrains-mono-latin.woff2` | JetBrains Mono，wght 400–700 可变 | jetbrains.com/lp/mono | SIL Open Font License 1.1 |

再分发时请随附上游的 OFL 全文与版权声明。

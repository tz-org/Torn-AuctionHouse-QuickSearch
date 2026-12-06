# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues in **`tz-org/Torn-AuctionHouse-QuickSearch`** (public —— GitHub Pages 的免费额度只对公开仓库开放，见 `docs/adr/0003`). Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body-file <path>`. Use `--body-file` for multi-line bodies (UTF-8).
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`. Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>` (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only; 0 means startable).
- **Comment on an issue**: `gh issue comment <number> --body-file <path>`.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`.
- **Close**: post the explanation as a comment, then `gh issue close <number>`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone. Before the first `gh issue create` of a session, confirm with `gh repo view --json nameWithOwner` that the target is `tz-org/Torn-AuctionHouse-QuickSearch` and not an upstream parent.

## WorkBuddy 环境下必须遵守的写操作封装

WorkBuddy 沙箱会给 `gh` 注入 HTTP 代理，Go 的 http2 客户端在收到 GOAWAY 时会重放 POST，导致同一 issue 或评论出现两份（间隔 7–16 秒、退出码 0、只打印后一份）。

**所有非幂等写操作**（`issue create` / `comment` / `close`、`pr comment`、`release create`、`gh api` 的 POST/PATCH/DELETE）一律走封装：

```bash
PY="C:/Users/knight/.workbuddy/binaries/python/versions/3.13.12/python.exe"
S="C:/Users/knight/.workbuddy/skills/gh-safe-writes/scripts/gh_safe.py"
"$PY" "$S" create --repo tz-org/Torn-AuctionHouse-QuickSearch --title "..." --body-file .temp/ticket.md --label ready-for-agent
```

只读命令（`issue list` / `view`、`api` GET）可以裸跑。写操作之后核对条数（`gh_safe.py verify`）。详见 `gh-safe-writes` skill。

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

## When a skill says "publish to the issue tracker"

Create a GitHub issue in `tz-org/Torn-AuctionHouse-QuickSearch`.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

# GitHub Actions usage examples

## Basic setup (private repository)

```yaml
name: diff-review
on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
        with:
          fetch-depth: 0
      - run: git fetch origin ${{ github.base_ref }}
      - run: git diff origin/${{ github.base_ref }}...HEAD > pr.diff
      - uses: ./action
        with:
          diff-path: pr.diff
          api-url: ${{ secrets.DIFF_REVIEW_API_URL }}
          api-token: ${{ secrets.DIFF_REVIEW_API_TOKEN }}
          min-severity: warning
```

## Monorepo with path filter

```yaml
on:
  pull_request:
    paths:
      - 'packages/api/**'
      - 'packages/core/**'

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
        with:
          fetch-depth: 0
      - run: |
          git fetch origin ${{ github.base_ref }}
          git diff origin/${{ github.base_ref }}...HEAD -- packages/ > pr.diff
      - uses: ./action
        with:
          diff-path: pr.diff
          api-url: ${{ secrets.DIFF_REVIEW_API_URL }}
          api-token: ${{ secrets.DIFF_REVIEW_API_TOKEN }}
          model: gpt-4
```

## Fork pull requests (no secrets)

Fork PRs cannot access repository secrets. The workflow posts a summary comment
instead of calling the authenticated review API:

```yaml
jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Fork PR notice
        if: github.event.pull_request.head.repo.full_name != github.repository
        run: |
          echo "Fork PR detected - skipping authenticated review"
      - uses: ./action
        if: github.event.pull_request.head.repo.full_name == github.repository
        with:
          diff-path: pr.diff
          api-url: ${{ secrets.DIFF_REVIEW_API_URL }}
          api-token: ${{ secrets.DIFF_REVIEW_API_TOKEN }}
```

## Scheduled re-review

```yaml
on:
  schedule:
    - cron: '0 9 * * 1'
  workflow_dispatch:

jobs:
  review-open-prs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/github-script@v6
        with:
          script: |
            const { data } = await github.rest.pulls.list({
              owner: context.repo.owner,
              repo: context.repo.repo,
              state: 'open'
            });
            console.log(`Open PRs: ${data.length}`);
```

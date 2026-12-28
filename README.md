# LogLoom · Merge server logs in your browser

An API reports a timeout. Did the worker receive the job? Open [index.html](index.html) from a downloaded copy, align the two logs and filter by request ID. All processing stays in your browser.

[简体中文](README.zh-CN.md)

## Follow a request across two services

1. Open `index.html` locally. Click **从本机导入日志** and select [api.log](examples/api.log) and [worker.log](examples/worker.log) together. You can also paste text into individual source cards.
2. Enter `+08:00` on the worker card. The API already uses UTC. If any file is empty, exceeds 5 MiB, duplicates a source name or contains invalid UTF-8, the entire import is rejected and the current sources stay intact.
3. Click **解析并合并** and search for `req-1042`. You should see six events. The worker received the job at 08:41:02.890 UTC, 115 ms before the API reported a timeout. The error keeps both lines of its stack trace.

No installation, server or network connection is required.

To reproduce the incident conclusion without a browser, run `npm run demo`. The checked-in script asserts the six matching events and prints one compact evidence record, including the measured 115 ms lead. The test suite executes the same demo so the README result cannot drift silently.

## Align two clocks

Clear the worker offset and set the default to UTC. The same job now appears eight hours late. Restore `+08:00` on the worker and compare again. Timestamps with an explicit zone keep their original instant.

[API log](examples/api.log) · [Worker log](examples/worker.log) · [Parser](src/parser.js) · [Parser tests](tests/parser.test.js)

## Supported input

Each event must begin with one of these timestamp forms:

```text
2026-10-15T08:41:03Z
2026-10-15T08:41:03.005+08:00
2026-10-15 16:41:03
2026-10-15 16:41:03.005
```

The first two forms include a zone. For space-separated timestamps, set the default UTC offset once. Override it on individual sources when machines use different local clocks. A zone in the timestamp always takes precedence. Fractional seconds may contain one to nine digits. UTC display and both export formats pad to at least three digits and keep all additional digits.

The result count includes the time from the first to the last matching timestamp across all pages. Two records at `.123000001` and `.123000008` are seven nanoseconds apart, even if the later one was imported first. Clock skew still affects this comparison. A single timestamp or an undated preamble cannot establish an interval.

Lines without a timestamp continue the preceding event. Text before the first timestamp is retained as an `UNKNOWN`, unparsed event instead of being discarded. Log levels are detected on the timestamp line from `TRACE`, `DEBUG`, `INFO`, `WARN`, `WARNING`, `ERROR`, and `FATAL`; `WARNING` is normalized to `WARN`. Words in stack traces and continuation lines do not change the event level.

Give each source a unique name, including pasted logs. For example, name two copies of `api.log` by host so you can tell them apart in the exported timeline.

The screen shows up to 100 events per page. Markdown and JSON downloads include every match across all pages. Editing a source clears the previous results until you parse again.

## Output

The timeline is sorted by instant while preserving input order for equal timestamps. Source, level, and keyword filters affect both the screen and exports. JSON exports use only these fields:

```json
{
  "timestamp": "2026-10-15T08:41:03.005Z",
  "source": "API",
  "level": "ERROR",
  "message": "ERROR upstream timeout id=req-1042\n    at fetchProfile (profile.js:42:11)",
  "raw": "2026-10-15T08:41:03.005Z ERROR upstream timeout id=req-1042\n    at fetchProfile (profile.js:42:11)"
}
```

JSON keeps the original strings. Markdown renders control characters such as terminal escape sequences as visible `\uNNNN` text so a copied log cannot alter the report structure or a terminal display.

## Privacy and limits

- Log text stays in the current browser tab. LogLoom has no backend, analytics, cookies, or remote assets.
- Each source is limited to 5 MiB. Parsing and filtering still run in the browser’s main thread.
- For logs with long continuation blocks, run `node scripts/continuations.js` to measure one million short lines as a single event. It prints the median of three warmed runs and process peak RSS.
- Exported files contain the original log text. Review them for secrets before sharing.
- Version 0.1 recognizes the two timestamp families above. It does not infer time zones or accept custom parsing rules.

## Development

The application uses plain HTML, CSS, and JavaScript. Node.js 20 or newer is needed only to run the tests:

```sh
node --test
```

Continuous integration runs the same tests on Linux and Windows with Node.js 24. No package installation is needed.

## Contributing

Keep changes focused on reliable local timeline building. Include a test for parser, filtering, or export behavior changes, and avoid dependencies unless the platform cannot solve the problem clearly.

## License

[MIT](LICENSE)


---

[Project index](https://github.com/7w0nder5)　·　[CI runs](https://github.com/7w0nder5/01-logloom/actions)

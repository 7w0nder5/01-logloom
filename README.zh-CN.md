# LogLoom · 001

[English](README.md)

## 把两台机器的时间排在一起

API 在 08:41:03.005 UTC 报超时。将 worker 时区设为 `+08:00`，它在 08:41:02.890 UTC 已接单。两条记录相差 **115 ms**。

[API 日志](examples/api.log) · [任务日志](examples/worker.log) · [时间解析](src/parser.js) · [解析测试](tests/parser.test.js)

解压源码后，用 Microsoft Edge 打开 [index.html](index.html)。点击“从本机导入日志”，同时选择上面两份样例。在 worker 来源卡片填入 `+08:00`，点击“解析并合并”，搜索 `req-1042`。应看到六条事件，异常栈仍属于同一条错误记录。时间戳的小数秒可使用一至九位；不足三位时补零，超过毫秒精度的部分直接截断且不舍入。

不打开浏览器也可运行 `npm run demo` 复核结论。脚本会断言六条匹配事件，并输出一条紧凑证据记录，其中包含实测的 115 ms 时间差；测试套件也会执行该脚本，避免说明与样例静默漂移。

每个来源最多 5 MiB。筛选后导出的 Markdown 或 JSON 包含所有匹配页和原始文本。分享前请先检查凭据与个人信息。

---

[全部项目](https://github.com/7w0nder5)　·　[持续集成](https://github.com/7w0nder5/01-logloom/actions)

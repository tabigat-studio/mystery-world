// Переключатели ТОЛЬКО для локальной разработки. В production никто не вызывает ничего, что их включает:
// единственный код, меняющий эти флаги, находится в src/dev_entry.js, а он не входит в production-сборку (wrangler.toml -> main=src/index.js).
export const hooks={mailCapture:false,allowLoopbackPush:false};

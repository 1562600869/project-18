import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CITY_LIST } from './cities.js';

// ─────────────────────────────────────────────────────────────
// 配置
// ─────────────────────────────────────────────────────────────
const MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 1000; // 指数退避基准：1s → 2s → 4s
const BATCH_SIZE = 5;             // 每批并发数
const BATCH_INTERVAL_MS = 800;    // 批次间延迟，避免触发限流
const REQUEST_TIMEOUT_MS = 10_000; // 单次请求超时
const API_BASE = 'https://wttr.in';
const OUTPUT_FILE = '中国城市天气速览.md';

// ─────────────────────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────────────────────

/** 延迟指定毫秒 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 带重试的异步操作（指数退避）
 * 第 n 次失败后等待 BASE * 2^n 毫秒再重试
 */
async function withRetry(fn, label) {
  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        const delayMs = RETRY_BASE_DELAY_MS * 2 ** attempt;
        console.warn(`  ⚠  ${label} 第 ${attempt + 1} 次失败，${delayMs}ms 后重试…`);
        await sleep(delayMs);
      }
    }
  }
  throw lastError;
}

// ─────────────────────────────────────────────────────────────
// 天气数据获取
// ─────────────────────────────────────────────────────────────

/**
 * 从 wttr.in 获取单个城市的当前天气
 * @returns {{ name, region, temp, feelsLike, humidity, weather, wind, visibility } | null}
 */
async function fetchCityWeather(city, region) {
  const url = `${API_BASE}/${encodeURIComponent(city.query)}?format=j1`;

  return withRetry(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'ChinaWeatherBot/1.0 (+https://github.com)',
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const current = data?.current_condition?.[0];

      if (!current) {
        throw new Error('响应中缺少 current_condition 字段');
      }

      return {
        name: city.name,
        region,
        temp: current.temp_C,
        feelsLike: current.FeelsLikeC,
        humidity: current.humidity,
        weather: current.weatherDesc?.[0]?.value ?? '未知',
        wind: current.windspeedKmph,
        visibility: current.visibility,
      };
    } finally {
      clearTimeout(timer);
    }
  }, `${city.name}(${region})`);
}

/**
 * 分批并发执行异步任务，每批之间暂停 intervalMs
 */
async function processBatches(tasks, batchSize, intervalMs) {
  const results = [];
  for (let i = 0; i < tasks.length; i += batchSize) {
    const batch = tasks.slice(i, i + batchSize);
    results.push(...(await Promise.all(batch)));
    // 非最后一批时等待
    if (i + batchSize < tasks.length) {
      await sleep(intervalMs);
    }
  }
  return results;
}

/**
 * 拉取所有城市的天气数据，失败的城市记录错误但不中断流程
 */
async function fetchAllWeather() {
  const tasks = [];

  for (const group of CITY_LIST) {
    for (const city of group.cities) {
      tasks.push(
        fetchCityWeather(city, group.region).catch((err) => {
          console.error(`  ✗  ${city.name}(${group.region}) 最终失败：${err.message}`);
          return { name: city.name, region: group.region, error: err.message };
        })
      );
    }
  }

  console.log(`  共 ${tasks.length} 个城市，每批 ${BATCH_SIZE} 个并发…\n`);
  return processBatches(tasks, BATCH_SIZE, BATCH_INTERVAL_MS);
}

// ─────────────────────────────────────────────────────────────
// Markdown 表格生成
// ─────────────────────────────────────────────────────────────

/**
 * 按区域分组，生成完整的 Markdown 文档内容
 */
function generateMarkdown(results) {
  const timestamp = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  const successCount = results.filter((r) => !r.error).length;
  const failCount = results.filter((r) => r.error).length;

  const lines = [
    '# 🌏 中国城市天气速览',
    '',
    `> 数据来源：[wttr.in](https://wttr.in)  `,
    `> 更新时间：${timestamp}（北京时间）  `,
    `> 城市总数：${successCount} 成功 / ${failCount} 失败`,
    '',
  ];

  // 按区域顺序生成表格
  for (const group of CITY_LIST) {
    const groupResults = results.filter((r) => r.region === group.region);
    if (groupResults.length === 0) continue;

    lines.push(`## ${group.region}`, '');
    lines.push('| 城市 | 天气 | 气温 | 体感 | 湿度 | 风速 |');
    lines.push('| :--- | :--- | :---: | :---: | :---: | :---: |');

    for (const r of groupResults) {
      if (r.error) {
        lines.push(`| ${r.name} | ⚠️ 获取失败 | — | — | — | — |`);
      } else {
        lines.push(
          `| ${r.name} ` +
          `| ${r.weather} ` +
          `| ${r.temp}°C ` +
          `| ${r.feelsLike}°C ` +
          `| ${r.humidity}% ` +
          `| ${r.wind} km/h |`
        );
      }
    }
    lines.push('');
  }

  // 底部说明
  lines.push('---', '');
  lines.push(
    '*气温单位：摄氏度（°C）｜湿度：百分比（%）｜风速：公里/小时（km/h）*'
  );

  return lines.join('\n');
}

// ─────────────────────────────────────────────────────────────
// 主入口
// ─────────────────────────────────────────────────────────────

async function main() {
  console.log('═══════════════════════════════════════════');
  console.log('   🌤  中国城市天气速览 生成器');
  console.log('═══════════════════════════════════════════\n');

  // 1. 拉取天气数据
  console.log('▸ 步骤 1/2：拉取全国天气数据');
  const results = await fetchAllWeather();
  const ok = results.filter((r) => !r.error).length;
  console.log(`\n  ✓ 完成：${ok} 成功，${results.length - ok} 失败\n`);

  // 2. 生成 Markdown
  console.log('▸ 步骤 2/2：生成 Markdown 表格');
  const outputPath = join(process.cwd(), OUTPUT_FILE);
  const markdown = generateMarkdown(results);
  await writeFile(outputPath, markdown, 'utf-8');
  console.log(`  ✓ 已写入：${outputPath}\n`);

  console.log('═══════════════════════════════════════════');
  console.log(`  ✅ 完成！共处理 ${results.length} 个城市`);
  console.log('═══════════════════════════════════════════');
}

main().catch((err) => {
  console.error('✗ 发生未预期错误：', err);
  process.exit(1);
});

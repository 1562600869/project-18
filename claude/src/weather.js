const https = require('https');
const fs = require('fs');
const path = require('path');

// ─── 城市列表（按地区分组） ───
const REGIONS = [
  {
    name: '华北',
    cities: [
      { city: '北京', province: '北京市' },
      { city: '天津', province: '天津市' },
      { city: '石家庄', province: '河北省' },
      { city: '太原', province: '山西省' },
      { city: '呼和浩特', province: '内蒙古' },
    ],
  },
  {
    name: '东北',
    cities: [
      { city: '沈阳', province: '辽宁省' },
      { city: '长春', province: '吉林省' },
      { city: '哈尔滨', province: '黑龙江省' },
    ],
  },
  {
    name: '华东',
    cities: [
      { city: '上海', province: '上海市' },
      { city: '南京', province: '江苏省' },
      { city: '杭州', province: '浙江省' },
      { city: '合肥', province: '安徽省' },
      { city: '福州', province: '福建省' },
      { city: '南昌', province: '江西省' },
      { city: '济南', province: '山东省' },
    ],
  },
  {
    name: '华中',
    cities: [
      { city: '郑州', province: '河南省' },
      { city: '武汉', province: '湖北省' },
      { city: '长沙', province: '湖南省' },
    ],
  },
  {
    name: '华南',
    cities: [
      { city: '广州', province: '广东省' },
      { city: '南宁', province: '广西' },
      { city: '海口', province: '海南省' },
    ],
  },
  {
    name: '西南',
    cities: [
      { city: '重庆', province: '重庆市' },
      { city: '成都', province: '四川省' },
      { city: '贵阳', province: '贵州省' },
      { city: '昆明', province: '云南省' },
      { city: '拉萨', province: '西藏' },
    ],
  },
  {
    name: '西北',
    cities: [
      { city: '西安', province: '陕西省' },
      { city: '兰州', province: '甘肃省' },
      { city: '西宁', province: '青海省' },
      { city: '银川', province: '宁夏' },
      { city: '乌鲁木齐', province: '新疆' },
    ],
  },
  {
    name: '港澳台',
    cities: [
      { city: '香港', province: '香港' },
      { city: '澳门', province: '澳门' },
      { city: '台北', province: '台湾省' },
    ],
  },
];

// ─── 常见天气英文→中文映射 ───
const WEATHER_ZH = {
  'Sunny': '晴',
  'Clear': '晴',
  'Partly cloudy': '多云',
  'Partly Cloudy': '多云',
  'Cloudy': '阴',
  'Overcast': '阴',
  'Mist': '薄雾',
  'Fog': '雾',
  'Patchy rain possible': '局部可能有雨',
  'Patchy rain nearby': '附近有零星雨',
  'Light rain': '小雨',
  'Light rain shower': '小阵雨',
  'Light drizzle': '毛毛雨',
  'Moderate rain': '中雨',
  'Moderate rain at times': '间歇性中雨',
  'Heavy rain': '大雨',
  'Heavy rain at times': '间歇性大雨',
  'Moderate or heavy rain shower': '中到大阵雨',
  'Torrential rain shower': '暴雨',
  'Patchy light rain': '零星小雨',
  'Patchy light rain with thunder': '零星小雨伴雷',
  'Moderate or heavy rain with thunder': '中到大雨伴雷',
  'Thundery outbreaks possible': '可能有雷阵雨',
  'Thundery outbreaks in nearby': '附近有雷阵雨',
  'Patchy snow possible': '局部可能有雪',
  'Light snow': '小雪',
  'Moderate snow': '中雪',
  'Heavy snow': '大雪',
  'Blizzard': '暴风雪',
  'Patchy light snow': '零星小雪',
  'Light snow showers': '小阵雪',
  'Patchy light drizzle': '零星毛毛雨',
  'Freezing drizzle': '冻毛毛雨',
  'Ice pellets': '冰粒',
  'Light sleet': '小雨夹雪',
  'Moderate or heavy sleet': '中到大雨夹雪',
  'Haze': '霾',
};

// 构建小写key的映射表，用于大小写不敏感匹配
const WEATHER_ZH_LOWER = {};
for (const [k, v] of Object.entries(WEATHER_ZH)) {
  WEATHER_ZH_LOWER[k.toLowerCase()] = v;
}

/**
 * 翻译单个天气词条（大小写不敏感，自动trim）
 */
function translateOne(s) {
  const key = s.trim().toLowerCase();
  return WEATHER_ZH_LOWER[key] || s.trim();
}

/**
 * 翻译天气描述：先整体匹配，再按逗号拆分逐段翻译
 */
function translateWeather(desc) {
  desc = desc.trim();
  const whole = translateOne(desc);
  if (whole !== desc) return whole;
  if (desc.includes(',')) {
    return desc
      .split(',')
      .map((s) => s.trim())
      .map(translateOne)
      .join('、');
  }
  return desc;
}

// ─── 风向英文→中文映射 ───
const WIND_DIR_ZH = {
  'N': '北', 'NNE': '北东北', 'NE': '东北', 'ENE': '东东北',
  'E': '东', 'ESE': '东东南', 'SE': '东南', 'SSE': '南东南',
  'S': '南', 'SSW': '南西南', 'SW': '西南', 'WSW': '西西南',
  'W': '西', 'WNW': '西西北', 'NW': '西北', 'NNW': '北西北',
};

// ─── 配置 ───
const CONFIG = {
  maxRetries: 3,
  baseDelay: 1000,      // 重试基础延迟(ms)
  requestTimeout: 15000, // 单个请求超时(ms)
  concurrency: 3,        // 并发数
  batchDelay: 800,       // 批次间延迟(ms)
};

// ─── 工具函数 ───
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 发送HTTPS GET请求，返回Promise<string>
 */
function httpGet(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: CONFIG.requestTimeout }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        res.resume();
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve(data));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timeout for ${url}`));
    });
  });
}

/**
 * 带指数退避的重试请求
 */
async function fetchWithRetry(url, label) {
  let lastError;
  for (let attempt = 0; attempt <= CONFIG.maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        const delay = CONFIG.baseDelay * Math.pow(2, attempt - 1);
        console.log(`  ↻ 重试 ${label} (第${attempt}次, 等待${delay}ms)...`);
        await sleep(delay);
      }
      const raw = await httpGet(url);
      return JSON.parse(raw);
    } catch (err) {
      lastError = err;
      console.log(`  ✗ ${label} 请求失败: ${err.message}`);
    }
  }
  throw new Error(`${label} 在${CONFIG.maxRetries}次重试后仍然失败: ${lastError.message}`);
}

/**
 * 获取单个城市天气
 */
async function fetchCityWeather(cityInfo) {
  const { city, province } = cityInfo;
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1`;
  console.log(`  → 获取 ${city} 天气...`);
  try {
    const data = await fetchWithRetry(url, city);
    const current = data.current_condition[0];
    // 获取天气描述：优先 lang_zh，回退 weatherDesc，最后统一翻译
    let weatherDesc = '';
    if (current.lang_zh && current.lang_zh[0] && current.lang_zh[0].value) {
      weatherDesc = current.lang_zh[0].value;
    } else {
      weatherDesc = current.weatherDesc?.[0]?.value || '';
    }
    // 如果结果仍含英文字母，尝试翻译
    if (/[a-zA-Z]/.test(weatherDesc)) {
      weatherDesc = translateWeather(weatherDesc);
    }
    const windDir = WIND_DIR_ZH[current.winddir16Point] || current.winddir16Point;
    return {
      city,
      province,
      weather: weatherDesc,
      temp: current.temp_C,
      feelsLike: current.FeelsLikeC,
      humidity: current.humidity,
      windDir,
      windSpeed: current.windspeedKmph,
      visibility: current.visibility,
      success: true,
    };
  } catch (err) {
    console.log(`  ✗ ${city} 最终失败: ${err.message}`);
    return {
      city,
      province,
      weather: '获取失败',
      temp: '-',
      feelsLike: '-',
      humidity: '-',
      windDir: '-',
      windSpeed: '-',
      visibility: '-',
      success: false,
    };
  }
}

/**
 * 分批并发执行
 */
async function fetchAllWeather(regions) {
  const allCities = regions.flatMap((r) =>
    r.cities.map((c) => ({ ...c, region: r.name }))
  );
  const results = [];
  for (let i = 0; i < allCities.length; i += CONFIG.concurrency) {
    const batch = allCities.slice(i, i + CONFIG.concurrency);
    const batchResults = await Promise.all(
      batch.map((c) => fetchCityWeather(c))
    );
    batchResults.forEach((res, idx) => {
      res.region = batch[idx].region;
    });
    results.push(...batchResults);
    // 批次间延迟，避免限流
    if (i + CONFIG.concurrency < allCities.length) {
      await sleep(CONFIG.batchDelay);
    }
  }
  return results;
}

// ─── Markdown表格生成 ───

/** 计算字符串显示宽度（中文占2列） */
function displayWidth(str) {
  let w = 0;
  for (const ch of String(str)) {
    w += /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? 2 : 1;
  }
  return w;
}

/** 右填充到指定显示宽度 */
function padEnd(str, targetWidth) {
  const diff = targetWidth - displayWidth(String(str));
  return String(str) + ' '.repeat(Math.max(0, diff));
}

/** 居中填充到指定显示宽度 */
function padCenter(str, targetWidth) {
  const diff = targetWidth - displayWidth(String(str));
  if (diff <= 0) return String(str);
  const left = Math.floor(diff / 2);
  const right = diff - left;
  return ' '.repeat(left) + String(str) + ' '.repeat(right);
}

function generateMarkdown(regions, results) {
  const now = new Date();
  const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const successCount = results.filter((r) => r.success).length;
  const failCount = results.filter((r) => !r.success).length;

  let md = `# 🌤 中国城市天气速览\n\n`;
  md += `> 数据来源：[wttr.in](https://wttr.in)  \n`;
  md += `> 更新时间：${timestamp}  \n`;
  md += `> 成功获取 **${successCount}** 个城市，失败 **${failCount}** 个\n\n`;

  const headers = ['城市', '省份', '天气', '气温(°C)', '体感(°C)', '湿度(%)', '风向', '风速(km/h)', '能见度(km)'];

  for (const region of regions) {
    const regionResults = results.filter((r) => r.region === region.name);
    if (regionResults.length === 0) continue;

    md += `## ${region.name}\n\n`;

    // 计算各列所需宽度
    const rows = regionResults.map((r) => [
      r.city, r.province, r.weather,
      String(r.temp), String(r.feelsLike), String(r.humidity),
      r.windDir, String(r.windSpeed), String(r.visibility),
    ]);

    const colWidths = headers.map((h, i) => {
      const dataMax = Math.max(...rows.map((row) => displayWidth(row[i])));
      return Math.max(displayWidth(h), dataMax);
    });

    // 表头
    md += '| ' + headers.map((h, i) => padEnd(h, colWidths[i])).join(' | ') + ' |\n';
    md += '| ' + colWidths.map((w) => '-'.repeat(w)).join(' | ') + ' |\n';

    // 数据行
    for (const row of rows) {
      md += '| ' + row.map((cell, i) => padEnd(cell, colWidths[i])).join(' | ') + ' |\n';
    }
    md += '\n';
  }

  md += `---\n\n`;
  md += `*本报告由 Node.js 脚本自动生成，天气数据仅供参考*\n`;

  return md;
}

// ─── 主流程 ───
async function main() {
  console.log('🌤  中国城市天气速览 - 数据拉取脚本');
  console.log('='.repeat(45));

  const totalCities = REGIONS.reduce((sum, r) => sum + r.cities.length, 0);
  console.log(`📍 共 ${REGIONS.length} 个地区, ${totalCities} 个城市`);
  console.log(`⚙  并发数: ${CONFIG.concurrency}, 最大重试: ${CONFIG.maxRetries}`);
  console.log('');

  const startTime = Date.now();
  const results = await fetchAllWeather(REGIONS);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('');
  console.log(`✅ 数据拉取完成, 耗时 ${elapsed}s`);

  const md = generateMarkdown(REGIONS, results);
  const outputPath = path.resolve(__dirname, '..', '中国城市天气速览.md');
  fs.writeFileSync(outputPath, md, 'utf8');

  console.log(`📄 报告已生成: ${outputPath}`);

  const failedCities = results.filter((r) => !r.success);
  if (failedCities.length > 0) {
    console.log(`⚠  以下城市获取失败: ${failedCities.map((c) => c.city).join(', ')}`);
  }
}

main().catch((err) => {
  console.error('❌ 脚本执行失败:', err.message);
  process.exit(1);
});

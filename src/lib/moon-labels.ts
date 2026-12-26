import type { Forecast } from './moon-calendar';

// The catalogue name is also the display name, including on narrow screens.
export const clairObscur = 'Clair-Obscur Events';
export const archiveTitle = `天平动与 ${clairObscur} 年表`;
export const recommendationTitle = '摄影/目视目标推荐';

// The catalogue uses the original category names as keys. Keep them stable for
// filtering, and use the same wording for the menu, overview and search.
export const categories: Record<string, string> = {
  相位: '月相',
  月面大小: '月球视直径',
  '最高 / 最低月': '月球高度角排名',
  月食: '月食',
  行星合月: '行星合月',
  月掩行星: '月掩行星',
  极低照明率: '极低照明率',
  'Cheshire Moon': 'Cheshire Moon',
};

// The daily calendar and the surface archive both include Clair-Obscur Events.
export const isDailyEvent = (row: Forecast) =>
  row.cat === clairObscur || Object.hasOwn(categories, row.cat);

// Only reword the generated captions. Surface names are also LunarMap keys.
export function forecastLabels(row: Forecast) {
  let { title, info } = row;
  switch (row.cat) {
    case '月面大小':
      title = title.replace(/^最([大小])(.+月)$/, '$2 · 视直径最$1');
      info = info.replace(' · 距离 ', ' · 地月距离 ');
      break;
    case '最高 / 最低月':
      title = title.replace(
        /^最([高低])(.+) · 第(\d+)名$/,
        (_, direction, phase, rank) =>
          `${phase} · 高度角${direction === '高' ? '从高到低' : '从低到高'}第 ${rank} 名`,
      );
      info = info
        .replace(/^(地心|站心)高度 /, '月球高度角（$1） ')
        .replace('30 分钟采样', '每 30 分钟采样一次');
      break;
    case '极端天平动':
      info = info.replace('月缘余量 ', '到月缘的角距离 ');
      break;
    case '行星合月':
    case '月掩行星':
      info = info.replace('最小角距 ', '最小角距离 ');
      break;
    case '极低照明率':
      info = info.replace('单采样点', '仅一次采样符合条件');
      break;
    case 'Cheshire Moon':
      info = info
        .replace('黄道与地平夹角', '黄道面与地平面的夹角')
        .replace('月轴与地平夹角', '月球自转轴与地平面的夹角');
      break;
  }
  return { ...row, title, info };
}

/**
 * 全国主要城市列表，按地理区域分组
 * 包含所有省级行政中心及主要城市
 */
export const CITY_LIST = [
  {
    region: '华北',
    cities: [
      { name: '北京', query: 'Beijing' },
      { name: '天津', query: 'Tianjin' },
      { name: '石家庄', query: 'Shijiazhuang' },
      { name: '太原', query: 'Taiyuan' },
      { name: '呼和浩特', query: 'Hohhot' },
    ],
  },
  {
    region: '东北',
    cities: [
      { name: '沈阳', query: 'Shenyang' },
      { name: '长春', query: 'Changchun' },
      { name: '哈尔滨', query: 'Harbin' },
      { name: '大连', query: 'Dalian' },
    ],
  },
  {
    region: '华东',
    cities: [
      { name: '上海', query: 'Shanghai' },
      { name: '南京', query: 'Nanjing' },
      { name: '杭州', query: 'Hangzhou' },
      { name: '合肥', query: 'Hefei' },
      { name: '福州', query: 'Fuzhou' },
      { name: '厦门', query: 'Xiamen' },
      { name: '南昌', query: 'Nanchang' },
      { name: '济南', query: 'Jinan' },
      { name: '青岛', query: 'Qingdao' },
      { name: '苏州', query: 'Suzhou' },
    ],
  },
  {
    region: '华中',
    cities: [
      { name: '武汉', query: 'Wuhan' },
      { name: '长沙', query: 'Changsha' },
      { name: '郑州', query: 'Zhengzhou' },
    ],
  },
  {
    region: '华南',
    cities: [
      { name: '广州', query: 'Guangzhou' },
      { name: '深圳', query: 'Shenzhen' },
      { name: '南宁', query: 'Nanning' },
      { name: '海口', query: 'Haikou' },
    ],
  },
  {
    region: '西南',
    cities: [
      { name: '成都', query: 'Chengdu' },
      { name: '重庆', query: 'Chongqing' },
      { name: '贵阳', query: 'Guiyang' },
      { name: '昆明', query: 'Kunming' },
      { name: '拉萨', query: 'Lhasa' },
    ],
  },
  {
    region: '西北',
    cities: [
      { name: '西安', query: 'Xian' },
      { name: '兰州', query: 'Lanzhou' },
      { name: '西宁', query: 'Xining' },
      { name: '银川', query: 'Yinchuan' },
      { name: '乌鲁木齐', query: 'Urumqi' },
    ],
  },
  {
    region: '港澳台',
    cities: [
      { name: '香港', query: 'Hong+Kong' },
      { name: '澳门', query: 'Macau' },
      { name: '台北', query: 'Taipei' },
    ],
  },
];

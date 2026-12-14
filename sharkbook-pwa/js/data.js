/* 小鲨记账 · 静态数据与金额工具 */
(function () {
  'use strict';

  const APP_INFO = { name: '小鲨记账', slogan: '轻松记好每一笔', version: '1.3.3' };

  const ACCOUNT_TYPES = [
    { type: 'cash', name: '现金', icon: '💵', color: '#34C77B' },
    { type: 'debit', name: '储蓄卡', icon: '🏦', color: '#4C9AFF' },
    { type: 'credit', name: '信用卡', icon: '💳', color: '#FF6B81' },
    { type: 'alipay', name: '支付宝', icon: '支', color: '#1677FF' },
    { type: 'wechat', name: '微信', icon: '微', color: '#07C160' },
    { type: 'other', name: '其他', icon: '👛', color: '#8E7CFF' }
  ];

  /* 分类：id / 名称 / emoji / 颜色 / 收支类型 */
  const CATEGORY_SEED = [
    { id: 'food', name: '餐饮', icon: '🍜', color: '#FF8A4C', kind: 'expense' },
    { id: 'grocery', name: '买菜', icon: '🥬', color: '#34C77B', kind: 'expense' },
    { id: 'snack', name: '零食', icon: '🍪', color: '#F5B942', kind: 'expense' },
    { id: 'transport', name: '交通', icon: '🚌', color: '#4C9AFF', kind: 'expense' },
    { id: 'taxi', name: '打车', icon: '🚕', color: '#FFB020', kind: 'expense' },
    { id: 'shopping', name: '购物', icon: '🛍️', color: '#FF7A9E', kind: 'expense' },
    { id: 'clothes', name: '服饰', icon: '👕', color: '#B57BFF', kind: 'expense' },
    { id: 'home', name: '居家', icon: '🏠', color: '#6EC1E4', kind: 'expense' },
    { id: 'utility', name: '水电', icon: '💡', color: '#4DD0E1', kind: 'expense' },
    { id: 'telecom', name: '通讯', icon: '📱', color: '#5B8DEF', kind: 'expense' },
    { id: 'fun', name: '娱乐', icon: '🎮', color: '#8E7CFF', kind: 'expense' },
    { id: 'medical', name: '医疗', icon: '💊', color: '#FF6B6B', kind: 'expense' },
    { id: 'edu', name: '教育', icon: '📚', color: '#2BC9AE', kind: 'expense' },
    { id: 'gift', name: '人情', icon: '🎁', color: '#FF8FB1', kind: 'expense' },
    { id: 'pet', name: '宠物', icon: '🐾', color: '#FFA94D', kind: 'expense' },
    { id: 'sport', name: '运动', icon: '🏃', color: '#4ECDC4', kind: 'expense' },
    { id: 'travel', name: '旅行', icon: '✈️', color: '#45AAF2', kind: 'expense' },
    { id: 'beauty', name: '美容', icon: '💄', color: '#F368E0', kind: 'expense' },
    { id: 'digital', name: '数码', icon: '💻', color: '#7D8FA9', kind: 'expense' },
    { id: 'other', name: '其他', icon: '✨', color: '#9AA5B1', kind: 'expense' },
    { id: 'salary', name: '工资', icon: '💰', color: '#2BC9AE', kind: 'income' },
    { id: 'bonus', name: '奖金', icon: '🏆', color: '#FFB020', kind: 'income' },
    { id: 'parttime', name: '兼职', icon: '💼', color: '#4C9AFF', kind: 'income' },
    { id: 'invest', name: '理财', icon: '📈', color: '#34C77B', kind: 'income' },
    { id: 'redpacket', name: '红包', icon: '🧧', color: '#FF6B6B', kind: 'income' },
    { id: 'reimburse', name: '报销', icon: '🧾', color: '#8E7CFF', kind: 'income' },
    { id: 'other-in', name: '其他', icon: '✨', color: '#9AA5B1', kind: 'income' }
  ];

  const EMOJI_CHOICES = [
    '🍜', '🍚', '🍰', '☕', '🍺', '🥬', '🍎', '🚌', '🚇', '🚕', '⛽', '🛍️',
    '👕', '👟', '💄', '🏠', '💡', '🔌', '📱', '💻', '🎮', '🎬', '🎵', '📚',
    '✏️', '💊', '🏥', '🐾', '🏃', '✈️', '🎁', '🧧', '💰', '📈', '💼', '🏆',
    '🧾', '✨', '🎓', '🚗', '💧', '🔧', '🎂', '🧸', '🌸', '🍼', '🏋️', '🎨'
  ];

  const PROFILE_EMOJIS = ['🦈', '🐱', '🐶', '🐼', '🐰', '🦊', '🐻', '🐨', '🐯', '🦁', '🐸', '🐧', '🦄', '🌻', '🍀', '⚽️', '🎧', '📚'];

  /* 红白事 / 人情礼簿 */
  const GIFT_EVENTS = [
    { id: 'wedding', name: '婚礼', icon: '💒', color: '#FF7A9E' },
    { id: 'funeral', name: '白事', icon: '🕯️', color: '#8E9BA8' },
    { id: 'baby', name: '满月', icon: '🍼', color: '#FFB020' },
    { id: 'house', name: '乔迁', icon: '🏠', color: '#4C9AFF' },
    { id: 'birthday', name: '寿宴', icon: '🎂', color: '#FF8A4C' },
    { id: 'school', name: '升学', icon: '🎓', color: '#8E7CFF' },
    { id: 'business', name: '开业', icon: '🎉', color: '#2BC9AE' },
    { id: 'other', name: '其他', icon: '🎁', color: '#9AA5B1' }
  ];
  const GIFT_RELATIONS = ['亲戚', '朋友', '同事', '同学', '邻居', '其他'];

  const NOTE_PRESETS = ['早餐', '午餐', '晚餐', '咖啡', '地铁', '打车', '超市', '水果', '房租', '话费', '快递', '礼物'];

  const CATEGORY_COLORS = ['#FF8A4C', '#34C77B', '#F5B942', '#4C9AFF', '#FF7A9E', '#B57BFF', '#6EC1E4', '#FF6B6B', '#8E7CFF', '#2BC9AE'];

  const Money = {
    /** 金额（分）格式化：123456 -> "1,234.56" */
    fmt(cents, opts) {
      opts = opts || {};
      const decimals = opts.decimals == null ? 2 : opts.decimals;
      const value = (Number(cents) || 0) / 100;
      const neg = value < 0;
      const fixed = Math.abs(value).toFixed(decimals);
      const parts = fixed.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return (neg ? '-' : '') + (opts.symbol ? '¥' : '') + parts.join('.');
    },
    /** 紧凑显示：¥12,345 -> "1.2万"；¥3,200 -> "3,200" */
    compact(cents) {
      const v = Math.abs(Number(cents) || 0) / 100;
      const sign = (Number(cents) || 0) < 0 ? '-' : '';
      if (v >= 100000000) return sign + (v / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
      if (v >= 10000) return sign + (v / 10000).toFixed(1).replace(/\.0$/, '') + '万';
      return sign + Math.round(v).toLocaleString('en-US');
    },
    /** 带正负号：支出 -12.00 / 收入 +12.00 */
    signed(cents) {
      const n = Number(cents) || 0;
      return (n > 0 ? '+' : n < 0 ? '-' : '') + Money.fmt(Math.abs(n));
    }
  };

  window.AppData = { APP_INFO, ACCOUNT_TYPES, CATEGORY_SEED, EMOJI_CHOICES, PROFILE_EMOJIS, GIFT_EVENTS, GIFT_RELATIONS, NOTE_PRESETS, CATEGORY_COLORS };
  window.Money = Money;
})();

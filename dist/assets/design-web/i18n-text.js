/* PINN 共享字典查表模块（生产 i18n.js 与原型共用）。无构建、无外部依赖。
 * 单一职责：把一段中文文本翻成英文。查表 + 动态文案正则 + 「 · 」分段。
 * 字典由调用方注入（生产从 /static/locales/en.json 取，原型从 /locales/en.json 取），本模块不决定字典来源。 */
(function (root) {
  'use strict';
  function create(getDictionary) {
    function text(value) {
      var dictionary = getDictionary() || {};
      var key = value.trim(), out = dictionary[key];
      if (!out) {
        var m;
        if ((m = key.match(/^(\d+) 项改动$/))) out = m[1] + ' changes';
        else if ((m = key.match(/^已保存，请连接到新网络「(.+)」。$/))) out = 'Saved. Join the new network “' + m[1] + '”.';
        else if ((m = key.match(/^(.+)样本窗口$/))) out = (dictionary[m[1]] || m[1]) + ' sample window';
        else if ((m = key.match(/^(.+)读取结果$/))) out = (dictionary[m[1]] || m[1]) + ' results';
        else if ((m = key.match(/^(\d+) 秒前收到实时数据$/))) out = 'Live data received ' + m[1] + ' s ago';
        else if ((m = key.match(/^(\d+) 秒前更新$/))) out = 'Updated ' + m[1] + ' s ago';
        else if ((m = key.match(/^(\d+)% 已用$/))) out = m[1] + '% used';
        else if ((m = key.match(/^(\d+) 个射频$/))) out = m[1] + ' radios';
        else if ((m = key.match(/^刚刚更新 · (\d+) ms 前$/))) out = 'Updated ' + m[1] + ' ms ago';
        else if ((m = key.match(/^(.+?)：(.+)；最近 (\d+) 个样本，最低 (.+)，最高 (.+?)(；等待第二个样本)?$/))) out = (dictionary[m[1]] || m[1]) + ': ' + m[2] + '; ' + m[3] + ' samples, min ' + m[4] + ', max ' + m[5] + (m[6] ? '; waiting for the second sample' : '');
        else if ((m = key.match(/^为保证可读性，当前主题的强调色已调整为 (#[a-f0-9]+)。$/i))) out = 'Accent adjusted to ' + m[1] + ' for readable contrast in this theme.';
        else if ((m = key.match(/^有 (\d+) 条未读短信$/))) out = m[1] + ' unread messages';
        else if ((m = key.match(/^(\d+) 条未读短信$/))) out = m[1] + ' unread messages';
        else if ((m = key.match(/^事务 (.+)$/))) out = 'Transaction ' + m[1];
        else if ((m = key.match(/^请求 ([0-9a-f]{32})。$/))) out = 'Request ' + m[1] + '.';
      }
      if (!out) {
        var n;
        if ((n = key.match(/^(\d+)天(\d+)时$/))) out = n[1] + 'd ' + n[2] + 'h';
        else if ((n = key.match(/^(\d+)时(\d+)分$/))) out = n[1] + 'h ' + n[2] + 'm';
        else if ((n = key.match(/^(\d+) 个活动载波$/))) out = n[1] + ' active carriers';
        else if ((n = key.match(/^(\d+) 个 (NR |LTE )?活动载波$/))) out = n[1] + ' ' + (n[2] || '') + 'active carriers';
        else if ((n = key.match(/^主 (.+) MHz \/ (.+) MHz 活动带宽合计$/))) out = 'Primary ' + n[1] + ' MHz / ' + n[2] + ' MHz total active bandwidth';
        else if ((n = key.match(/^(\d+|--) 日重置$/))) out = 'Resets on day ' + n[1];
        else if ((n = key.match(/^终端 (\d+)$/))) out = 'Client ' + n[1];
        else if ((n = key.match(/^(\d+) 格信号（设备上报）$/))) out = n[1] + ' signal bars (reported by device)';
        else if ((n = key.match(/^短信 (\d+)$/))) out = 'SMS ' + n[1];
        else if ((n = key.match(/^配置 (\d+)$/))) out = 'Profile ' + n[1];
        else if ((n = key.match(/^每月 (.+) 日$/))) out = 'Day ' + n[1] + ' of each month';
        else if ((n = key.match(/^额度 (.+) GB$/))) out = 'Quota ' + n[1] + ' GB';
        else if ((n = key.match(/^告警 (.+)%$/))) out = 'Alert ' + n[1] + '%';
        else if ((n = key.match(/^频点 (\d+)$/))) out = 'ARFCN ' + n[1];
        else if ((n = key.match(/^(\d+) MHz 活动带宽合计$/))) out = n[1] + ' MHz total active bandwidth';
        else if (/\d+ MHz 活动带宽合计/.test(key)) out = key.replace(/(\d+) MHz 活动带宽合计/g, '$1 MHz total active bandwidth');
        else if ((n = key.match(/^主 (.+) MHz \/ (\d+) MHz 活动带宽合计$/))) out = 'Primary ' + n[1] + ' MHz / ' + n[2] + ' MHz total active bandwidth';
        else if (/ · ?$/.test(key)) {
          // 文本节点以分隔符结尾（如「PINN NEXT · 预览版 ·」，版本号是兄弟节点）
          out = text(key.replace(/ · ?$/, '')) + (value.endsWith(' · ') ? ' · ' : ' ·');
        }
        else if (key.indexOf(' · ') >= 0) {
          var segs = key.split(' · ');
          if (segs.some(function (x) { return x && !/[\u4e00-\u9fff]/.test(x) && dictionary[x] === undefined; })) {
            // 含纯 ASCII 段（版本号/代号）：只翻中文段，其余原样
            out = segs.map(function (x) { return /[\u4e00-\u9fff]/.test(x) ? text(x) : x; }).join(' · ');
          }
          if (!out) out = segs.map(text).join(' · ');
        }
      }
      if (!out) return value;
      // 整段命中（key 即 value 去空白后的全部内容）时直接返回译文，避免 replace 因首尾空白失配。
      if (value.trim() === key) return out;
      return value.replace(key, out);
    }
    return text;
  }
  var api = { create: create };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PinnI18nText = api;
})(typeof self !== 'undefined' ? self : this);

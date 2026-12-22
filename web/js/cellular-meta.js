// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — M2.5-C Cellular Semantics, PLMN Operator Lookup & 10 Presets
 * Ported with 1:1 parity from design/prototype/screen-v2/engine.js.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnCellularMeta = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const NR_BANDS = [1, 2, 3, 5, 7, 8, 18, 20, 26, 28, 29, 38, 40, 41, 48, 66, 71, 75, 77, 78, 79];
  const LTE_BANDS = [1, 2, 3, 4, 5, 7, 8, 18, 19, 20, 26, 28, 29, 32, 34, 38, 39, 40, 41, 42, 43, 48, 66, 71];

  const PLMN_MAP = {
    "46000": ["中国移动", "China Mobile"],
    "46002": ["中国移动", "China Mobile"],
    "46004": ["中国移动", "China Mobile"],
    "46007": ["中国移动", "China Mobile"],
    "46008": ["中国移动", "China Mobile"],
    "46013": ["中国移动", "China Mobile"],
    "46001": ["中国联通", "China Unicom"],
    "46006": ["中国联通", "China Unicom"],
    "46009": ["中国联通", "China Unicom"],
    "46010": ["中国联通", "China Unicom"],
    "46003": ["中国电信", "China Telecom"],
    "46005": ["中国电信", "China Telecom"],
    "46011": ["中国电信", "China Telecom"],
    "46012": ["中国电信", "China Telecom"],
    "46015": ["中国广电", "CBN"],
    "45412": ["中国移动香港", "CMHK"],
    "45413": ["中国移动香港", "CMHK"],
    "45501": ["澳门电讯", "CTM"],
    "45504": ["澳门电讯", "CTM"],
    "46692": ["中华电信", "Chunghwa"],
    "46601": ["远传电信", "FarEasTone"],
    "46697": ["台湾大哥大", "Taiwan Mobile"],
    "310410": ["AT&T", "AT&T"],
    "310260": ["T-Mobile", "T-Mobile"],
    "311480": ["Verizon", "Verizon"],
  };
  for (let i = 46020; i <= 46029; i++) PLMN_MAP[String(i)] = PLMN_MAP["46000"];
  PLMN_MAP["45407"] = PLMN_MAP["46001"];
  for (const code of ["46059", "45502", "45507"]) PLMN_MAP[code] = PLMN_MAP["46003"];
  PLMN_MAP["46060"] = PLMN_MAP["46061"] = PLMN_MAP["46015"];

  const ALIAS_MAP = {
    "CMCC 5GA": PLMN_MAP["46000"],
    "CUCC 5GA": PLMN_MAP["46001"],
    "CTCC 5GA": PLMN_MAP["46003"],
    "CBN 5GA": PLMN_MAP["46015"],
    "CHINA BROADNET 5G": PLMN_MAP["46015"],
    "CMHK": ["中国移动香港", "CMHK"],
    "CHINA MOBILE HK": ["中国移动香港", "CMHK"],
    "CHINA MOBILE HONG KONG": ["中国移动香港", "CMHK"],
    "CMCC HK": ["中国移动香港", "CMHK"],
    "CMCC-HK": ["中国移动香港", "CMHK"],
    "CMCC": ["中国移动", "China Mobile"],
    "CMCC 5G": ["中国移动", "China Mobile"],
    "CMCC-5G": ["中国移动", "China Mobile"],
    "CHN-CMCC": ["中国移动", "China Mobile"],
    "CHN-MOBILE": ["中国移动", "China Mobile"],
    "CHINA MOBILE": ["中国移动", "China Mobile"],
    "CHINA MOBILE 5G": ["中国移动", "China Mobile"],
    "CMIOT": ["中国移动", "China Mobile"],
    "移动": ["中国移动", "China Mobile"],
    "CUCC": ["中国联通", "China Unicom"],
    "CUCC 5G": ["中国联通", "China Unicom"],
    "CUCC-5G": ["中国联通", "China Unicom"],
    "CHN-UNICOM": ["中国联通", "China Unicom"],
    "CHINA UNICOM": ["中国联通", "China Unicom"],
    "CHINA UNICOM 5G": ["中国联通", "China Unicom"],
    "UNICOM": ["中国联通", "China Unicom"],
    "联通": ["中国联通", "China Unicom"],
    "CTCC": ["中国电信", "China Telecom"],
    "CTCC 5G": ["中国电信", "China Telecom"],
    "CTCC-5G": ["中国电信", "China Telecom"],
    "CHN-CT": ["中国电信", "China Telecom"],
    "CHN-TELECOM": ["中国电信", "China Telecom"],
    "CHINA TELECOM": ["中国电信", "China Telecom"],
    "CHINA TELECOM 5G": ["中国电信", "China Telecom"],
    "CT": ["中国电信", "China Telecom"],
    "TELECOM": ["中国电信", "China Telecom"],
    "电信": ["中国电信", "China Telecom"],
    "CBN": ["中国广电", "CBN"],
    "CBN 5G": ["中国广电", "CBN"],
    "CBN-5G": ["中国广电", "CBN"],
    "CHN-CBN": ["中国广电", "CBN"],
    "CHINA BROADNET": ["中国广电", "CBN"],
    "BROADNET": ["中国广电", "CBN"],
    "广电": ["中国广电", "CBN"],
    "CTM": ["澳门电讯", "CTM"],
    "CHUNGHWA": ["中华电信", "Chunghwa"],
    "CHUNGHWA TELECOM": ["中华电信", "Chunghwa"],
    "CHT": ["中华电信", "Chunghwa"],
    "FAREASTONE": ["远传电信", "FarEasTone"],
    "FET": ["远传电信", "FarEasTone"],
    "TAIWAN MOBILE": ["台湾大哥大", "Taiwan Mobile"],
    "TWM": ["台湾大哥大", "Taiwan Mobile"],
  };

  function servingPlmn(snap) {
    const radio = (snap && snap.cellular && snap.cellular.radio) || {};
    const sim = (snap && snap.cellular && snap.cellular.sim) || {};
    if (radio.plmn) return String(radio.plmn);
    if (radio.rmcc > 0 && radio.rmnc >= 0) {
      return String(radio.rmcc).padStart(3, "0") + String(radio.rmnc).padStart(2, "0");
    }
    const roaming = snap && snap.overview && snap.overview.roam && snap.overview.roam !== "home";
    if (!roaming && sim.mcc && sim.mnc) return String(sim.mcc) + String(sim.mnc);
    return "";
  }

  function localizeOperator(raw, en, plmn, fullname) {
    const s = String(raw || "").trim();
    if (/^LIMITED_SERVICE/i.test(s)) return en ? "Limited Service" : "受限服务";
    if (/^NO_SERVICE/i.test(s)) return en ? "No Service" : "无服务";
    if (/^EMERGENCY/i.test(s)) return en ? "Emergency Only" : "紧急呼叫";
    const lookup = (text) => {
      if (!text) return null;
      if (text.includes("中国移动香港")) return en ? "CMHK" : "中国移动香港";
      if (text.includes("中国移动")) return en ? "China Mobile" : "中国移动";
      if (text.includes("中国联通")) return en ? "China Unicom" : "中国联通";
      if (text.includes("中国电信")) return en ? "China Telecom" : "中国电信";
      if (text.includes("中国广电")) return en ? "CBN" : "中国广电";
      if (text.includes("澳门电讯")) return en ? "CTM" : "澳门电讯";
      if (text.includes("中华电信")) return en ? "Chunghwa" : "中华电信";
      if (text.includes("远传电信")) return en ? "FarEasTone" : "远传电信";
      if (text.includes("台湾大哥大")) return en ? "Taiwan Mobile" : "台湾大哥大";
      const hit = ALIAS_MAP[text.toUpperCase()];
      if (hit) return en ? hit[1] : hit[0];
      const digits = text.replace(/[\s-]/g, "");
      if (/^\d{5,6}$/.test(digits) && PLMN_MAP[digits]) {
        return en ? PLMN_MAP[digits][1] : PLMN_MAP[digits][0];
      }
      return null;
    };
    if (s) {
      return lookup(s) || (/^[0-9 -]+$/.test(s) && fullname ? lookup(fullname) || fullname : s);
    }
    if (fullname) return lookup(fullname) || fullname;
    if (plmn) {
      const hit = PLMN_MAP[String(plmn).replace(/[\s-]/g, "")];
      if (hit) return en ? hit[1] : hit[0];
    }
    return "—";
  }

  function operatorState(snap, en) {
    const ov = (snap && snap.overview) || {};
    const radio = (snap && snap.cellular && snap.cellular.radio) || {};
    const sim = (snap && snap.cellular && snap.cellular.sim) || {};
    const plmn = servingPlmn(snap);
    const rat = radio.network_type || ov.network_type || "";
    const rawOp = ov.operator || sim.operator || "";
    const fullOp = radio.operator_fullname || "";
    const lost = [rawOp, fullOp, rat].find((v) => /^(NO_SERVICE|LIMITED_SERVICE|EMERGENCY)/i.test(String(v || "")));
    if (lost) return localizeOperator(lost, en);
    if (sim.ct_roam_sim && ["20404", "45403", "45404", "45431"].includes(plmn)) {
      return en ? "China Telecom" : "中国电信";
    }
    return localizeOperator(rawOp, en, plmn, fullOp);
  }

  function ratDisplay(snap, en, compact) {
    if (!snap || !snap.overview) return "—";
    const ov = snap.overview;
    const radio = (snap.cellular && snap.cellular.radio) || {};
    const rat = String(radio.network_type || ov.network_type || "");
    if (/^NO[_ ]SERVICE/i.test(rat)) return en ? (compact ? "No Svc" : "No Service") : "无服务";
    if (/^No SIM/i.test(rat)) return en ? "No SIM" : "无 SIM 卡";
    if (/^(LIMITED|EMERGENCY)/i.test(rat)) {
      return compact ? (en ? "Limited" : "仅紧急") : (en ? "Limited Service" : "受限服务");
    }
    if (/^SEARCHING/i.test(rat)) return en ? "Searching" : "搜索中";
    const explicit = radio.rat_display || ov.rat_display;
    if (explicit) return explicit;
    if (/5G|SA|EN-?DC/i.test(rat)) {
      if (radio.is_5ga || ov.is_5ga) return "5GA";
      if (radio.is_5g_plus || ov.is_5g_plus || /5G_PLUS|5G\+/i.test(rat)) return "5G+";
      return "5G";
    }
    if (/^DC/i.test(rat)) return "3G+";
    if (/^HS|WCDMA|UMTS|3G/i.test(rat)) return "3G";
    if (/GSM|EDGE|GPRS|2G/i.test(rat)) return "2G";
    return (radio.is_4g_plus || ov.is_4g_plus) ? "4G+" : rat ? "4G" : "—";
  }

  function ratDetailed(snap, en) {
    const rat = ratDisplay(snap, en, false);
    const radio = (snap && snap.cellular && snap.cellular.radio) || {};
    const tech = radio.rat_tech || (snap && snap.overview && snap.overview.rat_tech) || "";
    if (rat.startsWith("5G") && (tech === "SA" || tech === "NSA")) {
      return `${rat} (${tech})`;
    }
    return rat;
  }

  function ratBadgeClass(snap) {
    const radio = (snap && snap.cellular && snap.cellular.radio) || {};
    const ov = (snap && snap.overview) || {};
    const rat = String(radio.network_type || ov.network_type || "");
    if (/^(NO[_ ]SERVICE|No SIM|LIMITED|EMERGENCY)/i.test(rat)) return "rat-badge is-warn";
    if (radio.is_5ga || ov.is_5ga) return "rat-badge is-5ga";
    if (radio.is_5g_plus || ov.is_5g_plus) return "rat-badge is-5g-plus";
    if (radio.is_4g_plus || ov.is_4g_plus) return "rat-badge is-4g-plus";
    return "rat-badge";
  }

  function aggregateBw(snap) {
    const radio = (snap && snap.cellular && snap.cellular.radio) || {};
    const ov = (snap && snap.overview) || {};
    const cc = Number(radio.ca_cc_count || ov.ca_cc_count || 0);
    const bw = Number(radio.total_bw_mhz || ov.total_bw_mhz || 0);
    return cc >= 2 && bw > 0 ? `${cc}CC · ${bw} MHz` : "";
  }

  function caState(snap, en) {
    const radio = (snap && snap.cellular && snap.cellular.radio) || {};
    const ov = (snap && snap.overview) || {};
    const rat = String(radio.network_type || ov.network_type || "");
    if (!rat || /^(NO|LIMITED|EMERGENCY|SEARCHING)/i.test(rat)) return "—";
    const is5ga = Boolean(radio.is_5ga || ov.is_5ga);
    const is5gPlus = Boolean(radio.is_5g_plus || ov.is_5g_plus);
    const is4gPlus = Boolean(radio.is_4g_plus || ov.is_4g_plus);
    const nrScc = Number(radio.nr_scc_count || 0);
    const nrBw = Number(radio.nr_total_bw_mhz || 0);
    const lteScc = Number(radio.lte_scc_count || 0);
    const lteBw = Number(radio.lte_total_bw_mhz || 0);
    const mid = is5gPlus && !is5ga;
    if (mid && !nrScc) return "5G+";
    const tag = mid ? "5G+" : (radio.rat_display || ov.rat_display || "5GA");
    if (is5ga && !nrScc && !nrBw) return tag;
    if (nrScc > 0 || is5ga) {
      return `NR ${1 + nrScc}CC` + (nrBw > 0 ? ` · ${nrBw} MHz` : "") + (is5ga || mid ? ` (${tag})` : "");
    }
    if (is4gPlus) {
      if (lteScc > 0 && lteBw > 0) return `LTE ${1 + lteScc}CC · ${lteBw} MHz (4G+)`;
      if (radio.lteca_state === "ca_activated") return en ? "4G+ · Active" : "4G+ · 已激活";
      return en ? "4G+ · Standby" : "4G+ · 已配置待激活";
    }
    return ov.ca_active ? (en ? "CA Active" : "载波聚合已激活") : (en ? "Single Carrier" : "单载波");
  }

  function evaluate5ga(plmn, tech, carriers) {
    const rows = Array.isArray(carriers) ? carriers : [];
    const nr = rows.filter((c) => c.rat === "NR");
    const lte = rows.filter((c) => c.rat === "LTE");
    const bw = (list) => list.reduce((sum, c) => sum + Number(c.bw_mhz || 0), 0);
    const [policy, glyph, threshold, bands] = ({
      "46000": ["cn_cmcc_cbn", "5GA", 160, []],
      "46011": ["cn_ctcc_cucc", "5GA", 200, []],
      "310410": ["us_att", "5G+", 80, ["n77", "n78"]],
      "310260": ["us_tmobile", "5G UC", 100, ["n41", "n77", "n78"]],
      "311480": ["us_verizon", "5G UW", 100, ["n77", "n78"]],
    })[String(plmn || "")] || ["default", "5GA", 200, []];

    const nrBw = bw(nr);
    const lteBw = bw(lte);
    const advanced =
      tech !== "LTE" &&
      (nr.length >= 3 ||
        (nr.length === 2 && nrBw >= threshold) ||
        nr.some((c) => bands.includes(c.band)));
    const mid =
      tech !== "LTE" &&
      !advanced &&
      nr.length >= 2 &&
      (policy === "default" || policy.startsWith("cn_"));
    const plus = tech === "LTE" && lte.length > 1;
    const ratDisplayVal =
      tech === "LTE" ? (plus ? "4G+" : "4G") : advanced ? glyph : mid ? "5G+" : "5G";

    return {
      nr_5ga_policy: policy,
      is_5ga: advanced,
      is_5g_plus: mid,
      is_4g_plus: plus,
      rat_tech: tech,
      rat_display: ratDisplayVal,
      nr_scc_count: Math.max(0, nr.length - 1),
      nr_total_bw_mhz: nrBw,
      lte_scc_count: Math.max(0, lte.length - 1),
      lte_total_bw_mhz: lteBw,
      ca_cc_count: rows.length,
      total_bw_mhz: nrBw + lteBw,
    };
  }

  // Exact 10 Cellular Presets matching M2.5-C / screen-v2/engine.js
  const CELLULAR_PRESETS = [
    { id: "5ga_cmcc", zh: "5GA 移动 2CC (200MHz)", en: "5GA CMCC 2CC (200MHz)", plmn: "46000", tech: "SA" },
    { id: "cmcc160", zh: "5GA 移动 2CC (160MHz)", en: "5GA CMCC 2CC (160MHz)", plmn: "46000", tech: "SA" },
    { id: "5g_plus", zh: "5G+ 电联 2CC (160MHz)", en: "5G+ CT 2CC (160MHz)", plmn: "46011", tech: "SA" },
    { id: "us_att", zh: "5G+ AT&T (n77)", en: "5G+ AT&T (n77)", plmn: "310410", tech: "SA" },
    { id: "us_tmo", zh: "5G UC T-Mobile (n41)", en: "5G UC T-Mobile (n41)", plmn: "310260", tech: "SA" },
    { id: "us_vzw", zh: "5G UW Verizon (n77)", en: "5G UW Verizon (n77)", plmn: "311480", tech: "SA" },
    { id: "sa_three", zh: "5GA 3CC (230MHz)", en: "5GA 3CC (230MHz)", plmn: "46000", tech: "SA" },
    { id: "sa_two", zh: "5G+ 移动 2CC (130MHz)", en: "5G+ 2CC (130MHz)", plmn: "46000", tech: "SA" },
    { id: "lte_plus", zh: "4G+ CA (40MHz)", en: "4G+ CA (40MHz)", plmn: "46000", tech: "LTE" },
    { id: "endc_dual", zh: "EN-DC 双信号", en: "EN-DC Dual Signal", plmn: "46000", tech: "NSA" },
  ];

  return {
    NR_BANDS,
    LTE_BANDS,
    PLMN_MAP,
    ALIAS_MAP,
    CELLULAR_PRESETS,
    servingPlmn,
    localizeOperator,
    operatorState,
    ratDisplay,
    ratDetailed,
    ratBadgeClass,
    aggregateBw,
    caState,
    evaluate5ga,
  };
});

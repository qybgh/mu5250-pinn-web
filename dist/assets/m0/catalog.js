// Static v3 prototype catalog (3 groups x 12 destinations). Pure JSON for check-design-system.cjs.
window.PinnCatalog = {
  "schema": 3,
  "baseline": "v3.0-rc1",
  "features": [
    {
      "scene": "overview",
      "title": [
        "概览",
        "Overview"
      ],
      "group": "common",
      "purpose": [
        "首屏查看 5G SA / 高铁态势、双卡、真旁路电池、流量、插件快捷条与折叠拓扑",
        "At-a-glance 5G SA / HST status, dual SIM, zero-current bypass battery, quota, active plugins and topology"
      ],
      "kind": "overview",
      "fields": [
        {
          "id": "connection",
          "label": [
            "蜂窝连接",
            "Connection"
          ],
          "type": "text",
          "value": "",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "state.cellular"
        },
        {
          "id": "traffic",
          "label": [
            "流量",
            "Traffic"
          ],
          "type": "text",
          "value": "",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "state.traffic"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "overview",
      "page_title": [
        "概览",
        "Overview"
      ],
      "section": "overview",
      "context": {
        "stats": [],
        "note": [
          "首屏看见连接、信号、速率、电量与流量",
          "Review overview, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.overview",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "cellular",
      "title": [
        "连接与载波",
        "Connection"
      ],
      "group": "common",
      "purpose": [
        "连接与载波观测与设置",
        "Connection inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "data_enabled",
          "label": [
            "移动数据",
            "Mobile data"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.cellular.data_enabled"
        },
        {
          "id": "mode",
          "label": [
            "网络制式",
            "Network mode"
          ],
          "type": "select",
          "value": "nr_sa",
          "options": [
            "nr_sa",
            "nr_nsa",
            "auto",
            "lte"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.cellular.mode"
        },
        {
          "id": "roaming",
          "label": [
            "数据漫游",
            "Data roaming"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.cellular.roaming"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "cellular",
      "page_title": [
        "蜂窝上网",
        "Cellular"
      ],
      "section": "connection",
      "context": {
        "stats": [
          {
            "label": [
              "当前连接",
              "Current link"
            ],
            "value": "5G SA · SIM 1",
            "binding": "feature.cellular"
          },
          {
            "label": [
              "主载波",
              "Primary carrier"
            ],
            "value": "n41 · 100 MHz",
            "binding": "feature.cellular"
          },
          {
            "label": [
              "RSRP / RSRQ",
              "RSRP / RSRQ"
            ],
            "value": "−82.2 dBm / −10.6 dB",
            "binding": "feature.cellular"
          },
          {
            "label": [
              "聚合带宽",
              "CA bandwidth"
            ],
            "value": "2 NR CC · 160 MHz",
            "binding": "feature.cellular"
          },
          {
            "label": [
              "运营商 QoS",
              "Carrier QoS"
            ],
            "value": [
              "QCI 9 · AMBR 未确认",
              "QCI 9 · AMBR unknown"
            ],
            "binding": "feature.cellular"
          },
          {
            "label": [
              "IP 连通性",
              "IP connectivity"
            ],
            "value": "IPv4 / IPv6",
            "binding": "feature.cellular"
          }
        ],
        "note": [
          "连接与载波是当前观测；制式偏好、漫游和拨号是不同控制。",
          "Current radio readings are distinct from RAT preference, roaming and data control."
        ]
      },
      "auditId": "feature.cellular",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "sim",
      "title": [
        "双卡与 APN",
        "Dual SIM & APN"
      ],
      "group": "common",
      "purpose": [
        "双卡与 APN观测与设置",
        "Dual SIM & APN inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "slot",
          "label": [
            "查看卡槽",
            "Viewed slot"
          ],
          "type": "select",
          "value": "1",
          "options": [
            "1",
            "2"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "state.sim"
        },
        {
          "id": "switch",
          "label": [
            "目标卡槽",
            "Target slot"
          ],
          "type": "select",
          "value": "1",
          "options": [
            "1",
            "2"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.sim.switch"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "cellular",
      "page_title": [
        "蜂窝上网",
        "Cellular"
      ],
      "section": "sim",
      "context": {
        "stats": [
          {
            "label": [
              "当前卡槽",
              "Active SIM"
            ],
            "value": "SIM 1",
            "binding": "feature.sim"
          },
          {
            "label": [
              "注册",
              "Registration"
            ],
            "value": [
              "已注册",
              "Registered"
            ],
            "binding": "feature.sim"
          },
          {
            "label": [
              "PIN状态",
              "PIN state"
            ],
            "value": [
              "未启用",
              "Disabled"
            ],
            "binding": "feature.sim"
          },
          {
            "label": [
              "第二卡槽",
              "Second slot"
            ],
            "value": [
              "需按机型确认",
              "Model-dependent"
            ],
            "binding": "feature.sim"
          }
        ],
        "note": [
          "卡槽状态、APN配置和eSIM档案分开；切换前说明断网和恢复条件。",
          "Separate SIM state, APN profiles and eSIM profiles; explain reconnection before switching."
        ]
      },
      "auditId": "feature.sim",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "apn",
      "title": [
        "APN 配置",
        "APN profiles"
      ],
      "group": "common",
      "purpose": [
        "APN 配置观测与设置",
        "APN profiles inspection and settings"
      ],
      "kind": "crud",
      "fields": [
        {
          "id": "name",
          "label": [
            "名称",
            "Name"
          ],
          "type": "text",
          "value": "示例 APN",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.apn.name"
        },
        {
          "id": "apn",
          "label": [
            "APN",
            "APN"
          ],
          "type": "text",
          "value": "demo.invalid",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "action.apn.list"
        },
        {
          "id": "protocol",
          "label": [
            "地址族",
            "IP family"
          ],
          "type": "select",
          "value": "dual",
          "options": [
            "ipv4",
            "ipv6",
            "dual"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.apn.protocol"
        },
        {
          "id": "password",
          "label": [
            "密码（只写）",
            "Password (write only)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.apn.password",
          "when": {
            "auth": [
              "pap",
              "chap"
            ]
          }
        },
        {
          "id": "slot",
          "label": [
            "目标卡槽",
            "SIM slot"
          ],
          "type": "select",
          "value": "1",
          "options": [
            "1",
            "2"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.apn.slot"
        },
        {
          "id": "auth",
          "label": [
            "认证方式",
            "Authentication"
          ],
          "type": "select",
          "value": "none",
          "options": [
            "none",
            "pap",
            "chap"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.apn.auth"
        },
        {
          "id": "username",
          "label": [
            "认证账号",
            "Username"
          ],
          "type": "text",
          "value": "",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.apn.username",
          "when": {
            "auth": [
              "pap",
              "chap"
            ]
          }
        },
        {
          "id": "make_active",
          "label": [
            "保存后启用",
            "Activate after saving"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.apn.make_active",
          "help": [
            "切换可能重建数据连接；当前使用的配置不能直接删除。",
            "Switching may reconnect mobile data. The active profile cannot be removed directly."
          ]
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "中国移动 5G (cmnet)",
          "cmnet",
          "双栈"
        ],
        [
          "企业专网示例 (corp.invalid)",
          "corp.invalid",
          "仅 IPv4"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "cellular",
      "page_title": [
        "蜂窝上网",
        "Cellular"
      ],
      "section": "sim",
      "nav": false,
      "context": {
        "stats": [
          {
            "label": [
              "选择模式",
              "Selection"
            ],
            "value": [
              "自动",
              "Automatic"
            ],
            "binding": "feature.apn"
          },
          {
            "label": [
              "当前配置",
              "Active profile"
            ],
            "value": [
              "运营商默认",
              "Carrier default"
            ],
            "binding": "feature.apn"
          },
          {
            "label": [
              "配置目标",
              "Target"
            ],
            "value": "SIM 1",
            "binding": "feature.apn"
          },
          {
            "label": [
              "连接类型",
              "IP family"
            ],
            "value": "IPv4v6",
            "binding": "feature.apn"
          }
        ],
        "note": [
          "配置列表、编辑和启用是不同任务；先选目标，凭据只写，切换失败保留原配置。",
          "List, edit and activate are distinct tasks. Select the target first; credentials are write-only."
        ]
      },
      "auditId": "feature.apn",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "usage",
      "title": [
        "流量与配额",
        "Data usage"
      ],
      "group": "common",
      "purpose": [
        "流量与配额观测与设置",
        "Data usage inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "enabled",
          "label": [
            "启用月度流量配额统计",
            "Monthly quota tracking"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.usage.enabled"
        },
        {
          "id": "limit",
          "label": [
            "月度套餐额度",
            "Monthly quota"
          ],
          "type": "number",
          "value": 300,
          "options": [],
          "unit": "GB",
          "secret": false,
          "min": 1,
          "max": 10000,
          "binding": "planned.usage.limit"
        },
        {
          "id": "warn",
          "label": [
            "超额预警比例",
            "Alert threshold"
          ],
          "type": "number",
          "value": 85,
          "options": [],
          "unit": "%",
          "secret": false,
          "min": 50,
          "max": 100,
          "binding": "planned.usage.warn"
        },
        {
          "id": "day",
          "label": [
            "每月结算清零日",
            "Billing reset day"
          ],
          "type": "number",
          "value": 1,
          "options": [],
          "unit": "日",
          "secret": false,
          "min": 1,
          "max": 31,
          "binding": "planned.usage.day"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "cellular",
      "page_title": [
        "蜂窝上网",
        "Cellular"
      ],
      "section": "usage",
      "context": {
        "stats": [
          {
            "label": [
              "今日",
              "Today"
            ],
            "value": "12.7 GB",
            "binding": "feature.network"
          },
          {
            "label": [
              "本月",
              "This month"
            ],
            "value": "68.2 GB",
            "binding": "feature.network"
          },
          {
            "label": [
              "剩余额度",
              "Remaining"
            ],
            "value": "231.8 GB",
            "binding": "feature.network"
          },
          {
            "label": [
              "计费周期",
              "Billing cycle"
            ],
            "value": [
              "每月1日",
              "Day 1"
            ],
            "binding": "feature.network"
          }
        ],
        "note": [
          "统计用量与运营商计费可能不同；额度、告警和超额动作分别确认。",
          "Usage counters can differ from billing. Review quota, warning and over-limit behavior separately."
        ]
      },
      "auditId": "feature.usage",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": [
        "traffic.month_limit.set"
      ]
    },
    {
      "scene": "tuning",
      "title": [
        "频段与高铁",
        "Bands & HST"
      ],
      "group": "common",
      "purpose": [
        "频段与高铁观测与设置",
        "Bands & HST inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "rat",
          "label": [
            "制式",
            "Radio type"
          ],
          "type": "select",
          "value": "nr_sa",
          "options": [
            "nr_sa",
            "nr_nsa",
            "lte"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.bands.rat"
        },
        {
          "id": "bands",
          "label": [
            "频段列表",
            "Bands"
          ],
          "type": "text",
          "value": "41,78",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "action.radio.band_lock.get"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "cellular",
      "page_title": [
        "蜂窝上网",
        "Cellular"
      ],
      "section": "tuning",
      "context": {
        "stats": [],
        "note": [
          "查看锁频现值，选择频段并预览失联恢复",
          "Review band selection, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.tuning",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "neighbors",
      "title": [
        "邻区与锁小区",
        "Neighbor cells"
      ],
      "group": "common",
      "purpose": [
        "邻区与锁小区观测与设置",
        "Neighbor cells inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "target",
          "label": [
            "候选小区",
            "Candidate cell"
          ],
          "type": "select",
          "value": "candidate-a",
          "options": [
            "candidate-a",
            "candidate-b"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.celllock.target"
        },
        {
          "id": "duration",
          "label": [
            "锁定方式",
            "Lock mode"
          ],
          "type": "select",
          "value": "temporary",
          "options": [
            "temporary",
            "persistent"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.celllock.duration"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "cellular",
      "page_title": [
        "蜂窝上网",
        "Cellular"
      ],
      "section": "neighbors",
      "context": {
        "stats": [],
        "note": [
          "按需查看候选，目标流程不泄露小区标识",
          "Review cell selection, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.neighbors",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "wifi",
      "title": [
        "主网络与 Wi-Fi 7",
        "Main Wi-Fi 7"
      ],
      "group": "common",
      "purpose": [
        "主网络与 Wi-Fi 7观测与设置",
        "Main Wi-Fi 7 inspection and settings"
      ],
      "kind": "wifi",
      "fields": [
        {
          "id": "enabled",
          "label": [
            "总开关",
            "Module enabled"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "action.wifi.radio.set"
        },
        {
          "id": "ssid",
          "label": [
            "网络名称",
            "Network name"
          ],
          "type": "text",
          "value": "PINN-DEMO",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "action.wifi.config.get"
        },
        {
          "id": "channel",
          "label": [
            "信道",
            "Channel"
          ],
          "type": "select",
          "value": "auto",
          "options": [
            "auto",
            "36",
            "44",
            "149"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.wifi.channel"
        },
        {
          "id": "width",
          "label": [
            "带宽",
            "Width"
          ],
          "type": "select",
          "value": "160",
          "options": [
            "80",
            "160"
          ],
          "unit": "MHz",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.wifi.width"
        },
        {
          "id": "isolate",
          "label": [
            "终端隔离",
            "Client isolation"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.wifi.isolate"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "wifi",
      "page_title": [
        "无线网络",
        "Wireless"
      ],
      "section": "main",
      "context": {
        "stats": [
          {
            "label": [
              "模块总开关",
              "Module switch"
            ],
            "value": [
              "开",
              "On"
            ],
            "binding": "feature.wifi"
          },
          {
            "label": [
              "2.4 GHz 主网络",
              "2.4 GHz main"
            ],
            "value": [
              "运行中 · 1 台",
              "Running · 1 client"
            ],
            "binding": "feature.wifi"
          },
          {
            "label": [
              "5 GHz 主网络",
              "5 GHz main"
            ],
            "value": [
              "运行中 · 2 台",
              "Running · 2 clients"
            ],
            "binding": "feature.wifi"
          }
        ],
        "note": [
          "配置已启用不等于 AP 已运行；修改后分别确认驱动状态与终端重连。",
          "Enabled configuration and running AP state are separate; check both after applying."
        ]
      },
      "auditId": "feature.wifi",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": [
        "wifi.radio.set"
      ]
    },
    {
      "scene": "relay",
      "title": [
        "智能中继 WISP",
        "Smart WISP"
      ],
      "group": "common",
      "purpose": [
        "智能中继 WISP观测与设置",
        "Smart WISP inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "mode",
          "label": [
            "工作方式",
            "Mode"
          ],
          "type": "select",
          "value": "relay",
          "options": [
            "relay",
            "mesh"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.relay.mode"
        },
        {
          "id": "network",
          "label": [
            "示例网络",
            "Example network"
          ],
          "type": "select",
          "value": "network-a",
          "options": [
            "network-a",
            "network-b"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.relay.network"
        },
        {
          "id": "secret",
          "label": [
            "连接密码（只写）",
            "Join password (write only)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.relay.secret"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "wifi",
      "page_title": [
        "无线网络",
        "Wireless"
      ],
      "section": "relay",
      "context": {
        "stats": [],
        "note": [
          "查看候选网络，预览覆盖扩展及管理连接恢复",
          "Review repeater / mesh, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.relay",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "clients",
      "title": [
        "在线与历史终端",
        "Connected & history"
      ],
      "group": "common",
      "purpose": [
        "在线与历史终端观测与设置",
        "Connected & history inspection and settings"
      ],
      "kind": "clients",
      "fields": [
        {
          "id": "name",
          "label": [
            "名称",
            "Name"
          ],
          "type": "text",
          "value": "终端 A",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "action.clients.list"
        },
        {
          "id": "group",
          "label": [
            "终端分组",
            "Group"
          ],
          "type": "select",
          "value": "personal",
          "options": [
            "personal",
            "guest"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.clients.group"
        },
        {
          "id": "paused",
          "label": [
            "暂停网络",
            "Pause access"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.clients.paused"
        },
        {
          "id": "reserve",
          "label": [
            "保留地址",
            "Reserve address"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.clients.reserve"
        },
        {
          "id": "address",
          "label": [
            "保留 IPv4",
            "Reserved IPv4"
          ],
          "type": "text",
          "value": "192.0.2.21",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.clients.address",
          "when": {
            "reserve": [
              true
            ]
          }
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "终端 A",
          "5 GHz",
          "在线"
        ],
        [
          "终端 B",
          "2.4 GHz",
          "在线"
        ],
        [
          "终端 C",
          "有线",
          "离线"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "clients",
      "page_title": [
        "客户端",
        "Clients"
      ],
      "section": "connected",
      "context": {
        "stats": [
          {
            "label": [
              "在线 / 已知",
              "Online / known"
            ],
            "value": "3 / 5",
            "binding": "feature.clients"
          },
          {
            "label": [
              "5 GHz / 2.4 GHz",
              "5 GHz / 2.4 GHz"
            ],
            "value": "2 / 1",
            "binding": "feature.clients"
          },
          {
            "label": [
              "地址保留",
              "Reservations"
            ],
            "value": "1",
            "binding": "feature.clients"
          },
          {
            "label": [
              "暂停上网",
              "Paused"
            ],
            "value": "0",
            "binding": "feature.clients"
          }
        ],
        "note": [
          "改名、地址保留和访问限制针对同一客户端；地址默认隐藏，显示名称不能作为写入身份。",
          "Naming, reservations and access controls belong to the same client. Display labels cannot identify a write target."
        ]
      },
      "auditId": "feature.clients",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "access",
      "title": [
        "访问控制",
        "Access control"
      ],
      "group": "common",
      "purpose": [
        "访问控制观测与设置",
        "Access control inspection and settings"
      ],
      "kind": "crud",
      "fields": [
        {
          "id": "name",
          "label": [
            "规则名称",
            "Rule name"
          ],
          "type": "text",
          "value": "访客限制",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.access.name"
        },
        {
          "id": "target",
          "label": [
            "终端",
            "Client"
          ],
          "type": "select",
          "value": "client-a",
          "options": [
            "client-a",
            "client-b"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.access.target"
        },
        {
          "id": "policy",
          "label": [
            "策略",
            "Policy"
          ],
          "type": "select",
          "value": "deny",
          "options": [
            "deny",
            "allow"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.access.policy"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "访客限制",
          "client-a",
          "deny"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "clients",
      "page_title": [
        "客户端",
        "Clients"
      ],
      "section": "access",
      "context": {
        "stats": [],
        "note": [
          "新增、编辑和删除终端访问规则",
          "Review access lists, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.access",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "sms",
      "title": [
        "短信会话",
        "SMS"
      ],
      "group": "common",
      "purpose": [
        "短信会话观测与设置",
        "SMS inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "recipient",
          "label": [
            "测试收件人",
            "Example recipient"
          ],
          "type": "select",
          "value": "recipient-a",
          "options": [
            "recipient-a",
            "recipient-b"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.sms.recipient"
        },
        {
          "id": "body",
          "label": [
            "正文",
            "Message"
          ],
          "type": "textarea",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "action.sms.list"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "测试发件人 A",
          "匿名示例消息一",
          "未读"
        ],
        [
          "测试发件人 B",
          "匿名示例消息二",
          "已读"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "comms",
      "page_title": [
        "通话与消息",
        "Calls & messages"
      ],
      "section": "sms",
      "context": {
        "stats": [
          {
            "label": [
              "设备存储",
              "Device storage"
            ],
            "value": "2 / 200",
            "binding": "feature.sms"
          },
          {
            "label": [
              "SIM存储",
              "SIM storage"
            ],
            "value": "0 / 50",
            "binding": "feature.sms"
          },
          {
            "label": [
              "未读",
              "Unread"
            ],
            "value": "2",
            "binding": "feature.sms"
          },
          {
            "label": [
              "发送状态",
              "Send state"
            ],
            "value": [
              "无进行中任务",
              "Idle"
            ],
            "binding": "feature.sms"
          }
        ],
        "note": [
          "查看和已读是不同动作；真实发送/删除是不可逆操作，示例恢复不代表设备可撤销。",
          "Viewing and marking read are separate. Real sends/deletes cannot be undone by restoring a prototype."
        ]
      },
      "auditId": "feature.sms",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "calls",
      "title": [
        "VoNR 网页电话",
        "VoNR calls"
      ],
      "group": "common",
      "purpose": [
        "VoNR 网页电话观测与设置",
        "VoNR calls inspection and settings"
      ],
      "kind": "v3",
      "fields": [],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "comms",
      "page_title": [
        "通话与消息",
        "Calls & messages"
      ],
      "section": "calls",
      "context": {
        "stats": [],
        "note": [
          "VoNR 网页电话",
          "VoNR calls"
        ]
      },
      "auditId": "feature.calls",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "voicemail",
      "title": [
        "语音留言箱",
        "Voicemail"
      ],
      "group": "common",
      "purpose": [
        "语音留言箱观测与设置",
        "Voicemail inspection and settings"
      ],
      "kind": "v3",
      "fields": [],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "comms",
      "page_title": [
        "通话与消息",
        "Calls & messages"
      ],
      "section": "voicemail",
      "context": {
        "stats": [],
        "note": [
          "语音留言箱",
          "Voicemail"
        ]
      },
      "auditId": "feature.voicemail",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "forwarding",
      "title": [
        "消息与告警推送",
        "Push & alerts"
      ],
      "group": "common",
      "purpose": [
        "消息与告警推送观测与设置",
        "Push & alerts inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "enabled",
          "label": [
            "启用转发",
            "Enable forwarding"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.enabled"
        },
        {
          "id": "method",
          "label": [
            "转发方式",
            "Method"
          ],
          "type": "select",
          "value": "webhook",
          "options": [
            "webhook",
            "smtp",
            "dingtalk",
            "sms"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.method"
        },
        {
          "id": "destination",
          "label": [
            "接收地址（示例）",
            "Destination (example)"
          ],
          "type": "text",
          "value": "https://example.invalid/hook",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.destination",
          "when": {
            "method": [
              "webhook",
              "dingtalk"
            ]
          }
        },
        {
          "id": "secret",
          "label": [
            "凭据（只写）",
            "Credential (write only)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.secret",
          "when": {
            "method": [
              "webhook",
              "dingtalk"
            ]
          }
        },
        {
          "id": "smtp_host",
          "label": [
            "SMTP 服务器",
            "SMTP host"
          ],
          "type": "text",
          "value": "mail.example.invalid",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.smtp_host",
          "when": {
            "method": [
              "smtp"
            ]
          }
        },
        {
          "id": "smtp_port",
          "label": [
            "加密连接",
            "Encrypted connection"
          ],
          "type": "select",
          "value": "587",
          "options": [
            "465",
            "587"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.smtp_port",
          "when": {
            "method": [
              "smtp"
            ]
          },
          "help": [
            "465 为直接 TLS；587 使用 STARTTLS。",
            "465 uses implicit TLS; 587 uses STARTTLS."
          ]
        },
        {
          "id": "smtp_user",
          "label": [
            "发件账号",
            "Sender account"
          ],
          "type": "text",
          "value": "sender@example.invalid",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.smtp_user",
          "when": {
            "method": [
              "smtp"
            ]
          }
        },
        {
          "id": "smtp_password",
          "label": [
            "授权口令（只写）",
            "App password (write-only)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.smtp_password",
          "when": {
            "method": [
              "smtp"
            ]
          }
        },
        {
          "id": "smtp_to",
          "label": [
            "收件地址",
            "Recipient"
          ],
          "type": "text",
          "value": "recipient@example.invalid",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.smtp_to",
          "when": {
            "method": [
              "smtp"
            ]
          }
        },
        {
          "id": "sms_to",
          "label": [
            "接收人示例标识",
            "Example recipient ID"
          ],
          "type": "text",
          "value": "recipient-a",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.sms_to",
          "when": {
            "method": [
              "sms"
            ]
          }
        },
        {
          "id": "keywords",
          "label": [
            "忽略关键词（每行一个）",
            "Ignored keywords (one per line)"
          ],
          "type": "textarea",
          "value": "广告",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.keywords",
          "section": [
            "过滤与隐私",
            "Filtering & privacy"
          ]
        },
        {
          "id": "blocked_senders",
          "label": [
            "忽略发送人（示例标识）",
            "Ignored senders (example IDs)"
          ],
          "type": "textarea",
          "value": "sender-blocked",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.blocked_senders",
          "section": [
            "过滤与隐私",
            "Filtering & privacy"
          ]
        },
        {
          "id": "include_info",
          "label": [
            "附带设备状态",
            "Include device status"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.include_info",
          "section": [
            "过滤与隐私",
            "Filtering & privacy"
          ],
          "help": [
            "默认不附带状态或身份信息。真实版本需逐字段确认披露范围。",
            "Off by default. The production design needs an explicit per-field disclosure scope."
          ]
        },
        {
          "id": "power_events",
          "label": [
            "电量变化通知",
            "Battery events"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forwarding.power_events",
          "section": [
            "过滤与隐私",
            "Filtering & privacy"
          ]
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "comms",
      "page_title": [
        "通话与消息",
        "Calls & messages"
      ],
      "section": "forwarding",
      "context": {
        "stats": [
          {
            "label": [
              "转发状态",
              "Forwarding"
            ],
            "value": [
              "未启用",
              "Disabled"
            ],
            "binding": "feature.forwarding"
          },
          {
            "label": [
              "去重与历史",
              "Deduplication"
            ],
            "value": [
              "仅新到消息",
              "New arrivals"
            ],
            "binding": "feature.forwarding"
          },
          {
            "label": [
              "短信转发预算",
              "SMS forwarding budget"
            ],
            "value": [
              "需独立配额",
              "Separate quota"
            ],
            "binding": "feature.forwarding"
          },
          {
            "label": [
              "最近投递",
              "Last delivery"
            ],
            "value": [
              "尚无记录",
              "None"
            ],
            "binding": "feature.forwarding"
          }
        ],
        "note": [
          "转发按渠道配置；过滤、去重、投递结果与短信资费分别可见。样例预检不会联系收件人。",
          "Configure by channel; inspect filters, deduplication, delivery results and SMS cost. Preview contacts nobody."
        ]
      },
      "auditId": "feature.forwarding",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "sip",
      "title": [
        "SIP 分机服务",
        "SIP server"
      ],
      "group": "common",
      "purpose": [
        "SIP 分机服务观测与设置",
        "SIP server inspection and settings"
      ],
      "kind": "v3",
      "fields": [],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "comms",
      "page_title": [
        "通话与消息",
        "Calls & messages"
      ],
      "section": "sip",
      "context": {
        "stats": [],
        "note": [
          "SIP 分机服务",
          "SIP server"
        ]
      },
      "auditId": "feature.sip",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "lan",
      "title": [
        "LAN / DHCP / DoH",
        "LAN / DHCP / DoH"
      ],
      "group": "common",
      "purpose": [
        "LAN / DHCP / DoH观测与设置",
        "LAN / DHCP / DoH inspection and settings"
      ],
      "kind": "form",
      "fields": [
        {
          "id": "dhcp",
          "label": [
            "DHCPv4 地址自动分配",
            "DHCPv4 server"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.dhcp"
        },
        {
          "id": "doh_enabled",
          "label": [
            "启用 DoH 加密 DNS 代理",
            "Encrypted DoH DNS"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.doh_enabled",
          "help": [
            "防止上游运营商 DNS 抢答与污染",
            "Prevents upstream DNS hijacking and spoofing"
          ]
        },
        {
          "id": "address",
          "label": [
            "LAN 网关地址",
            "LAN gateway IP"
          ],
          "type": "text",
          "value": "192.0.2.1",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.address",
          "help": [
            "修改后管理地址同步变更（内置配置版本号乐观锁）",
            "Updates the admin URL (protected by optimistic concurrency lock)"
          ]
        },
        {
          "id": "netmask",
          "label": [
            "子网掩码",
            "Subnet mask"
          ],
          "type": "text",
          "value": "255.255.255.0",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.netmask"
        },
        {
          "id": "start",
          "label": [
            "DHCP 起始地址",
            "DHCP pool start"
          ],
          "type": "text",
          "value": "192.0.2.100",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.start",
          "when": {
            "dhcp": [
              true
            ]
          }
        },
        {
          "id": "end",
          "label": [
            "DHCP 结束地址",
            "DHCP pool end"
          ],
          "type": "text",
          "value": "192.0.2.199",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.end",
          "when": {
            "dhcp": [
              true
            ]
          }
        },
        {
          "id": "lease",
          "label": [
            "租约有效期",
            "Lease time"
          ],
          "type": "number",
          "value": 24,
          "options": [],
          "unit": "h",
          "secret": false,
          "min": 1,
          "max": 720,
          "binding": "planned.lan.lease",
          "when": {
            "dhcp": [
              true
            ]
          }
        },
        {
          "id": "doh_url",
          "label": [
            "DoH 加密解析地址",
            "DoH endpoint URL"
          ],
          "type": "select",
          "value": "https://dns.alidns.com/dns-query",
          "options": [
            "https://dns.alidns.com/dns-query",
            "https://doh.pub/dns-query",
            "https://cloudflare-dns.com/dns-query"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.doh_url"
        },
        {
          "id": "dns_fallback",
          "label": [
            "兜底明文 DNS",
            "Bootstrap IPv4 DNS"
          ],
          "type": "text",
          "value": "223.5.5.5",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.lan.dns_fallback"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "lan",
      "page_title": [
        "局域网与路由",
        "LAN & routing"
      ],
      "section": "lan",
      "context": {
        "stats": [
          {
            "label": [
              "当前网关",
              "Gateway"
            ],
            "value": "192.0.2.1",
            "binding": "state.lan.gateway"
          },
          {
            "label": [
              "DHCP 地址池",
              "DHCP pool"
            ],
            "value": ".100 – .199",
            "binding": "state.lan.pool"
          },
          {
            "label": [
              "加密 DNS",
              "DoH status"
            ],
            "value": [
              "阿里 DoH 已启用",
              "AliDNS DoH active"
            ],
            "binding": "state.lan.doh"
          },
          {
            "label": [
              "配置乐观锁",
              "Config lock"
            ],
            "value": "rev.4",
            "binding": "state.lan.rev"
          }
        ],
        "note": [
          "修改 LAN 网关子网属断连提示写，提交后展示新管理地址引导。",
          "Changing the LAN subnet disconnects briefly and guides you to the new admin URL."
        ]
      },
      "auditId": "feature.lan",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "ipv6",
      "title": [
        "IPv6 双栈",
        "IPv6"
      ],
      "group": "common",
      "purpose": [
        "IPv6 双栈观测与设置",
        "IPv6 inspection and settings"
      ],
      "kind": "form",
      "fields": [
        {
          "id": "enabled",
          "label": [
            "IPv6",
            "IPv6 enabled"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.ipv6.enabled"
        },
        {
          "id": "ra",
          "label": [
            "路由通告",
            "Router advertisements"
          ],
          "type": "select",
          "value": "auto",
          "options": [
            "auto",
            "server",
            "disabled"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.ipv6.ra"
        },
        {
          "id": "prefix",
          "label": [
            "前缀来源",
            "Prefix source"
          ],
          "type": "select",
          "value": "auto",
          "options": [
            "auto",
            "manual"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.ipv6.prefix"
        },
        {
          "id": "manual_prefix",
          "label": [
            "手动前缀（示例）",
            "Manual prefix (example)"
          ],
          "type": "text",
          "value": "2001:db8:1::/64",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.ipv6.manual_prefix",
          "when": {
            "prefix": [
              "manual"
            ]
          }
        },
        {
          "id": "dhcpv6",
          "label": [
            "DHCPv6服务",
            "DHCPv6 service"
          ],
          "type": "select",
          "value": "auto",
          "options": [
            "auto",
            "server",
            "disabled"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.ipv6.dhcpv6"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "lan",
      "page_title": [
        "局域网与路由",
        "LAN & routing"
      ],
      "section": "ipv6",
      "context": {
        "stats": [
          {
            "label": [
              "WAN地址",
              "WAN address"
            ],
            "value": [
              "仅展示存在性",
              "Presence only"
            ],
            "binding": "feature.ipv6"
          },
          {
            "label": [
              "前缀来源",
              "Prefix source"
            ],
            "value": [
              "自动",
              "Automatic"
            ],
            "binding": "feature.ipv6"
          },
          {
            "label": [
              "路由通告",
              "RA"
            ],
            "value": [
              "自动",
              "Automatic"
            ],
            "binding": "feature.ipv6"
          },
          {
            "label": [
              "DHCPv6",
              "DHCPv6"
            ],
            "value": [
              "自动",
              "Automatic"
            ],
            "binding": "feature.ipv6"
          }
        ],
        "note": [
          "运营商前缀、LAN公告和DHCPv6分别配置；缺失不代表关闭。",
          "Separate delegated prefix, LAN advertisements and DHCPv6; missing information does not mean disabled."
        ]
      },
      "auditId": "feature.ipv6",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "multiwan",
      "title": [
        "多上行与 TTL",
        "Multi-WAN & TTL"
      ],
      "group": "common",
      "purpose": [
        "多上行与 TTL观测与设置",
        "Multi-WAN & TTL inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "mode",
          "label": [
            "策略",
            "Policy"
          ],
          "type": "select",
          "value": "failover",
          "options": [
            "failover",
            "balance"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.multiwan.mode"
        },
        {
          "id": "primary",
          "label": [
            "主出口",
            "Primary uplink"
          ],
          "type": "select",
          "value": "cellular",
          "options": [
            "cellular",
            "ethernet",
            "external-modem"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.multiwan.primary"
        },
        {
          "id": "probe",
          "label": [
            "检测间隔",
            "Probe interval"
          ],
          "type": "number",
          "value": 30,
          "options": [],
          "unit": "s",
          "secret": false,
          "min": 10,
          "max": 300,
          "binding": "planned.multiwan.probe"
        },
        {
          "id": "secondary",
          "label": [
            "备用线路",
            "Secondary link"
          ],
          "type": "select",
          "value": "ethernet",
          "options": [
            "cellular",
            "ethernet",
            "wifi"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.multiwan.secondary"
        },
        {
          "id": "failures",
          "label": [
            "连续失败门槛",
            "Failure threshold"
          ],
          "type": "number",
          "value": 3,
          "options": [],
          "unit": "",
          "secret": false,
          "min": 1,
          "max": 10,
          "binding": "planned.multiwan.failures"
        },
        {
          "id": "restore",
          "label": [
            "主线路恢复后切回",
            "Return to primary"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.multiwan.restore"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "lan",
      "page_title": [
        "局域网与路由",
        "LAN & routing"
      ],
      "section": "multiwan",
      "context": {
        "stats": [
          {
            "label": [
              "主线路",
              "Primary"
            ],
            "value": "Cellular",
            "binding": "feature.multiwan"
          },
          {
            "label": [
              "备用线路",
              "Secondary"
            ],
            "value": "Ethernet",
            "binding": "feature.multiwan"
          },
          {
            "label": [
              "切换策略",
              "Policy"
            ],
            "value": [
              "故障切换",
              "Failover"
            ],
            "binding": "feature.multiwan"
          },
          {
            "label": [
              "恢复行为",
              "Recovery"
            ],
            "value": [
              "主线稳定后切回",
              "Return after primary stabilizes"
            ],
            "binding": "feature.multiwan"
          }
        ],
        "note": [
          "探测失败门槛、切换与恢复分开；已有会话可能中断。",
          "Separate probe failure thresholds, failover and restoration; existing sessions may disconnect."
        ]
      },
      "auditId": "feature.multiwan",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "firewall",
      "title": [
        "防火墙策略",
        "Firewall"
      ],
      "group": "common",
      "purpose": [
        "防火墙策略观测与设置",
        "Firewall inspection and settings"
      ],
      "kind": "crud",
      "fields": [
        {
          "id": "name",
          "label": [
            "规则名称",
            "Rule name"
          ],
          "type": "text",
          "value": "示例限制",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.name"
        },
        {
          "id": "policy",
          "label": [
            "处理方式",
            "Policy"
          ],
          "type": "select",
          "value": "deny",
          "options": [
            "deny",
            "allow",
            "reject"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.policy"
        },
        {
          "id": "enabled",
          "label": [
            "启用规则",
            "Enable rule"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.enabled"
        },
        {
          "id": "source",
          "label": [
            "来源区域",
            "Source zone"
          ],
          "type": "select",
          "value": "wan",
          "options": [
            "wan",
            "lan",
            "guest",
            "router"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.source"
        },
        {
          "id": "destination",
          "label": [
            "目标区域",
            "Destination zone"
          ],
          "type": "select",
          "value": "lan",
          "options": [
            "lan",
            "router",
            "wan"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.destination"
        },
        {
          "id": "protocol",
          "label": [
            "协议",
            "Protocol"
          ],
          "type": "select",
          "value": "tcp",
          "options": [
            "tcp",
            "udp",
            "icmp",
            "all"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.protocol"
        },
        {
          "id": "port",
          "label": [
            "目标端口（留空为全部）",
            "Destination port (blank for all)"
          ],
          "type": "text",
          "value": "8088",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.port",
          "when": {
            "protocol": [
              "tcp",
              "udp"
            ]
          }
        },
        {
          "id": "log",
          "label": [
            "记录匹配事件",
            "Log matches"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.firewall.log",
          "section": [
            "审计",
            "Audit"
          ]
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "阻断公网 SSH 探测",
          "wan → router",
          "tcp : 22",
          "deny"
        ],
        [
          "放行 Tailscale UDP 直连",
          "wan → router",
          "udp : 41641",
          "allow"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "security",
      "page_title": [
        "安全与访问",
        "Security & access"
      ],
      "section": "firewall",
      "context": {
        "stats": [
          {
            "label": [
              "默认入站",
              "Default inbound"
            ],
            "value": [
              "拒绝未请求流量",
              "Reject unsolicited traffic"
            ],
            "binding": "feature.firewall"
          },
          {
            "label": [
              "可信区域",
              "Trusted zone"
            ],
            "value": "LAN",
            "binding": "feature.firewall"
          },
          {
            "label": [
              "规则顺序",
              "Order"
            ],
            "value": [
              "按列表顺序匹配",
              "Match in list order"
            ],
            "binding": "feature.firewall"
          },
          {
            "label": [
              "命中计数",
              "Matches"
            ],
            "value": [
              "nftables 实时统计",
              "nftables live counters"
            ],
            "binding": "feature.firewall"
          }
        ],
        "note": [
          "区域默认策略与单条例外分开；规则启用不证明外网可达。",
          "Zone policy and rule exceptions are separate; enabling a rule does not establish WAN reachability."
        ]
      },
      "auditId": "feature.firewall",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "forward",
      "title": [
        "端口转发 / DMZ / UPnP",
        "Port forward & UPnP"
      ],
      "group": "common",
      "purpose": [
        "端口转发 / DMZ / UPnP观测与设置",
        "Port forward & UPnP inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "name",
          "label": [
            "规则名称",
            "Rule name"
          ],
          "type": "text",
          "value": "测试服务",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forward.name"
        },
        {
          "id": "protocol",
          "label": [
            "协议",
            "Protocol"
          ],
          "type": "select",
          "value": "tcp",
          "options": [
            "tcp",
            "udp",
            "tcp_udp"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forward.protocol",
          "when": {
            "dmz": [
              false
            ]
          }
        },
        {
          "id": "port",
          "label": [
            "外部端口",
            "External port"
          ],
          "type": "number",
          "value": 8088,
          "options": [],
          "unit": "",
          "secret": false,
          "min": 1,
          "max": 65535,
          "binding": "planned.forward.port",
          "when": {
            "dmz": [
              false
            ]
          }
        },
        {
          "id": "target",
          "label": [
            "内部终端",
            "Internal client"
          ],
          "type": "select",
          "value": "client-a",
          "options": [
            "client-a",
            "client-b"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forward.target"
        },
        {
          "id": "dmz",
          "label": [
            "启用 DMZ",
            "Enable DMZ"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forward.dmz"
        },
        {
          "id": "internal_port",
          "label": [
            "内部端口",
            "Internal port"
          ],
          "type": "number",
          "value": 8088,
          "options": [],
          "unit": "",
          "secret": false,
          "min": 1,
          "max": 65535,
          "binding": "planned.forward.internal_port",
          "when": {
            "dmz": [
              false
            ]
          }
        },
        {
          "id": "enabled",
          "label": [
            "启用映射",
            "Enable mapping"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forward.enabled"
        },
        {
          "id": "acknowledge",
          "label": [
            "已理解DMZ会扩大暴露范围",
            "I understand DMZ exposure"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.forward.acknowledge",
          "when": {
            "dmz": [
              true
            ]
          }
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "测试服务",
          "tcp",
          "8088"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "security",
      "page_title": [
        "安全与访问",
        "Security & access"
      ],
      "section": "forward",
      "context": {
        "stats": [
          {
            "label": [
              "公网可达性",
              "Public reachability"
            ],
            "value": [
              "未验证",
              "Unverified"
            ],
            "binding": "feature.forward"
          },
          {
            "label": [
              "映射规则",
              "Mappings"
            ],
            "value": "1",
            "binding": "feature.forward"
          },
          {
            "label": [
              "DMZ",
              "DMZ"
            ],
            "value": [
              "默认关闭",
              "Off by default"
            ],
            "binding": "feature.forward"
          },
          {
            "label": [
              "端口占用",
              "Port conflicts"
            ],
            "value": [
              "提交前检查",
              "Check before applying"
            ],
            "binding": "feature.forward"
          }
        ],
        "note": [
          "CGNAT、防火墙和映射是不同条件；目标终端与内部端口必须一起核对。",
          "CGNAT, firewall and mapping are separate conditions; verify the client and internal port together."
        ]
      },
      "auditId": "feature.forward",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "qos",
      "title": [
        "智能队列 QoS",
        "Smart QoS"
      ],
      "group": "common",
      "purpose": [
        "智能队列 QoS观测与设置",
        "Smart QoS inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "enabled",
          "label": [
            "QoS",
            "QoS enabled"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.qos.enabled"
        },
        {
          "id": "download",
          "label": [
            "下载上限",
            "Download limit"
          ],
          "type": "number",
          "value": 100,
          "options": [],
          "unit": "Mb/s",
          "secret": false,
          "min": 1,
          "max": 2000,
          "binding": "planned.qos.download"
        },
        {
          "id": "upload",
          "label": [
            "上传上限",
            "Upload limit"
          ],
          "type": "number",
          "value": 20,
          "options": [],
          "unit": "Mb/s",
          "secret": false,
          "min": 1,
          "max": 1000,
          "binding": "planned.qos.upload"
        },
        {
          "id": "priority",
          "label": [
            "优先终端",
            "Priority client"
          ],
          "type": "select",
          "value": "client-a",
          "options": [
            "client-a",
            "client-b"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.qos.priority"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "security",
      "page_title": [
        "安全与访问",
        "Security & access"
      ],
      "section": "qos",
      "context": {
        "stats": [],
        "note": [
          "规划本地排队与终端优先级；运营商 AMBR 只在蜂窝页观测",
          "Plan local queues and client priority; carrier AMBR is observed on Cellular."
        ]
      },
      "auditId": "feature.qos",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "tasks",
      "title": [
        "定时计划任务",
        "Scheduled tasks"
      ],
      "group": "common",
      "purpose": [
        "定时计划任务观测与设置",
        "Scheduled tasks inspection and settings"
      ],
      "kind": "crud",
      "fields": [
        {
          "id": "name",
          "label": [
            "任务名称",
            "Task name"
          ],
          "type": "text",
          "value": "夜间静默慢充时段",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.tasks.name"
        },
        {
          "id": "action",
          "label": [
            "执行动作",
            "Action"
          ],
          "type": "select",
          "value": "slow_charge",
          "options": [
            "slow_charge",
            "restart",
            "wifi_off",
            "airplane",
            "switch_sim"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.tasks.action"
        },
        {
          "id": "time",
          "label": [
            "触发时间",
            "Trigger time"
          ],
          "type": "time",
          "value": "23:00",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.tasks.time"
        },
        {
          "id": "repeat",
          "label": [
            "每日循环执行",
            "Repeat daily"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.tasks.repeat"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [
        [
          "夜间静默慢充时段",
          "23:00 · 每日",
          "温控 6 档慢充"
        ],
        [
          "凌晨空闲维护重启",
          "04:30 · 每日",
          "定时重启"
        ],
        [
          "深夜自动关闭 Wi-Fi",
          "01:30 · 工作日",
          "定时开关 Wi-Fi"
        ]
      ],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "automation",
      "page_title": [
        "自动化",
        "Automation"
      ],
      "section": "tasks",
      "context": {
        "stats": [
          {
            "label": [
              "任务预算",
              "Task budget"
            ],
            "value": [
              "3 / 16",
              "3 / 16"
            ],
            "binding": "feature.tasks"
          },
          {
            "label": [
              "设备时间",
              "Device time"
            ],
            "value": "08:00 · UTC+8",
            "binding": "feature.tasks"
          },
          {
            "label": [
              "最近触发",
              "Last attempt"
            ],
            "value": [
              "无",
              "None"
            ],
            "binding": "feature.tasks"
          },
          {
            "label": [
              "错过时间",
              "Missed execution"
            ],
            "value": [
              "不补跑",
              "No catch-up"
            ],
            "binding": "feature.tasks"
          }
        ],
        "note": [
          "先选择受控动作再填写参数；时钟未同步、重复触发和失败结果必须可见。",
          "Use bounded actions, expose clock validity, duplicate suppression and failed results."
        ]
      },
      "auditId": "feature.tasks",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "recovery",
      "title": [
        "链路与基带自愈",
        "Auto recovery"
      ],
      "group": "common",
      "purpose": [
        "链路与基带自愈观测与设置",
        "Auto recovery inspection and settings"
      ],
      "kind": "form",
      "fields": [
        {
          "id": "ssr_enabled",
          "label": [
            "MPSS 基带崩溃自动热恢复 (SSR)",
            "MPSS modem SSR auto-recovery"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.recovery.ssr",
          "help": [
            "基带异常时仅热复位 modem 子系统并重拨 QMI，免整机重启",
            "Restarts only the MPSS modem subsystem and redials QMI without rebooting the router"
          ]
        },
        {
          "id": "enabled",
          "label": [
            "活跃流量无回包被动重拨",
            "Passive stall redial on active traffic"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.recovery.enabled",
          "help": [
            "仅当终端存在上行请求但连续无下行回包时触发探测，零空载耗电",
            "Probes only when active client traffic receives no reply; zero idle battery drain"
          ]
        },
        {
          "id": "interval",
          "label": [
            "被动失联判定窗口",
            "Stall detection window"
          ],
          "type": "select",
          "value": "60",
          "options": [
            "30",
            "60",
            "120"
          ],
          "unit": "s",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.recovery.interval"
        },
        {
          "id": "failures",
          "label": [
            "连续探测失败次数",
            "Consecutive probe failures"
          ],
          "type": "number",
          "value": 3,
          "options": [],
          "unit": "",
          "secret": false,
          "min": 1,
          "max": 10,
          "binding": "planned.recovery.failures"
        },
        {
          "id": "cooldown",
          "label": [
            "重拨冷却保护间隔",
            "Redial cooldown"
          ],
          "type": "number",
          "value": 300,
          "options": [],
          "unit": "s",
          "secret": false,
          "min": 180,
          "max": 3600,
          "binding": "planned.recovery.cooldown",
          "help": [
            "至少 180 秒，防止弱网基站下频繁重拨雪崩",
            "At least 180 s to prevent redial storms in weak coverage"
          ]
        },
        {
          "id": "redials",
          "label": [
            "单轮最大重拨次数",
            "Max redial attempts"
          ],
          "type": "number",
          "value": 3,
          "options": [],
          "unit": "",
          "secret": false,
          "min": 1,
          "max": 5,
          "binding": "planned.recovery.redials"
        },
        {
          "id": "probes",
          "label": [
            "HTTPS 连通性复核地址",
            "HTTPS verification probes"
          ],
          "type": "textarea",
          "value": "https://connectivitycheck.platform.hicloud.com\nhttps://wifi.vivo.com.cn",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.recovery.probes",
          "help": [
            "1–4 个不含凭据、查询参数或显式端口的 HTTPS 地址",
            "1–4 unique HTTPS URLs without credentials, queries or explicit ports"
          ]
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "automation",
      "page_title": [
        "自动化",
        "Automation"
      ],
      "section": "recovery",
      "context": {
        "stats": [
          {
            "label": [
              "MPSS SSR 状态",
              "MPSS SSR"
            ],
            "value": [
              "已开启 · 0 次崩溃",
              "Active · 0 crashes"
            ],
            "binding": "state.recovery.ssr"
          },
          {
            "label": [
              "探测触发模式",
              "Probe mode"
            ],
            "value": [
              "被动流量感知",
              "Passive traffic-aware"
            ],
            "binding": "state.recovery.mode"
          },
          {
            "label": [
              "重拨冷却时间",
              "Cooldown"
            ],
            "value": "300 s",
            "binding": "state.recovery.cooldown"
          },
          {
            "label": [
              "最近自愈动作",
              "Last action"
            ],
            "value": [
              "无异常触发",
              "None triggered"
            ],
            "binding": "state.recovery.last"
          }
        ],
        "note": [
          "被动感知策略避免熄屏浅睡时产生周期性空载心跳唤醒。",
          "Passive detection avoids waking the modem during s2idle sleep when no traffic is active."
        ]
      },
      "auditId": "feature.recovery",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "power",
      "title": [
        "电池与旁路供电",
        "Battery & bypass"
      ],
      "group": "common",
      "purpose": [
        "电池与旁路供电观测与设置",
        "Battery & bypass inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "enabled",
          "label": [
            "充电保护",
            "Charge protection"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.charging.enabled"
        },
        {
          "id": "limit",
          "label": [
            "停止阈值",
            "Stop at"
          ],
          "type": "number",
          "value": 80,
          "options": [],
          "unit": "%",
          "secret": false,
          "min": 50,
          "max": 100,
          "binding": "planned.charging.limit"
        },
        {
          "id": "resume",
          "label": [
            "恢复阈值",
            "Resume below"
          ],
          "type": "number",
          "value": 75,
          "options": [],
          "unit": "%",
          "secret": false,
          "min": 30,
          "max": 95,
          "binding": "planned.charging.resume"
        },
        {
          "id": "long_protection",
          "label": [
            "保留原厂长期充电保护",
            "Keep vendor long-charge protection"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.charging.long_protection",
          "section": [
            "长期充电保护",
            "Long-charge protection"
          ],
          "help": [
            "与百分比上限分开。上游提供保持/解除长期充电保护；B29未验证。",
            "Separate from percentage limits. Upstream has long-charge hold control; B29 is unverified."
          ]
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "device",
      "page_title": [
        "设备",
        "Device"
      ],
      "section": "power",
      "context": {
        "stats": [
          {
            "label": [
              "电量",
              "Battery"
            ],
            "value": "56%",
            "binding": "feature.charging"
          },
          {
            "label": [
              "电池温度",
              "Temperature"
            ],
            "value": "32°C",
            "binding": "feature.charging"
          },
          {
            "label": [
              "当前充电",
              "Charging"
            ],
            "value": [
              "充电中",
              "Charging"
            ],
            "binding": "feature.charging"
          },
          {
            "label": [
              "策略所有者",
              "Policy owner"
            ],
            "value": [
              "待适配",
              "Unadapted"
            ],
            "binding": "feature.charging"
          },
          {
            "label": [
              "长期保护阈值",
              "Long-charge threshold"
            ],
            "value": [
              "16 h · 上游默认",
              "16 h · upstream default"
            ],
            "binding": "feature.charging"
          },
          {
            "label": [
              "手动覆盖",
              "Manual override"
            ],
            "value": [
              "无",
              "None"
            ],
            "binding": "feature.charging"
          }
        ],
        "note": [
          "百分比上限参考Luya策略；长期保护参考zwrt驱动策略，两者不能合并为同一个开关。",
          "Percentage caps and vendor long-charge holds use different policies and must remain distinct."
        ]
      },
      "auditId": "feature.power",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "usb",
      "title": [
        "USB 网络协议",
        "USB tethering"
      ],
      "group": "common",
      "purpose": [
        "USB 网络协议观测与设置",
        "USB tethering inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "role",
          "label": [
            "角色",
            "Role"
          ],
          "type": "select",
          "value": "device",
          "options": [
            "device",
            "host"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.usb.role"
        },
        {
          "id": "mode",
          "label": [
            "用途",
            "Use"
          ],
          "type": "select",
          "value": "network",
          "options": [
            "network",
            "charging",
            "storage"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.usb.mode"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "device",
      "page_title": [
        "设备",
        "Device"
      ],
      "section": "usb",
      "context": {
        "stats": [
          {
            "label": [
              "当前角色",
              "Role"
            ],
            "value": "Device",
            "binding": "feature.usb"
          },
          {
            "label": [
              "网络功能",
              "Function"
            ],
            "value": "USB networking",
            "binding": "feature.usb"
          },
          {
            "label": [
              "协商速率",
              "Negotiated speed"
            ],
            "value": "High-speed · 480 Mb/s",
            "binding": "feature.usb"
          },
          {
            "label": [
              "允许切换",
              "Switch capability"
            ],
            "value": [
              "B29 未验证",
              "Unverified"
            ],
            "binding": "feature.usb"
          }
        ],
        "note": [
          "协商速率是链路上限，不是实测吞吐；调试模式不作为普通设置开放。",
          "Link speed is not measured throughput; debug mode is not a normal setting."
        ]
      },
      "auditId": "feature.usb",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "screen",
      "title": [
        "机身屏幕工坊",
        "Screen studio"
      ],
      "group": "common",
      "purpose": [
        "机身屏幕工坊观测与设置",
        "Screen studio inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "brightness",
          "label": [
            "亮度",
            "Brightness"
          ],
          "type": "number",
          "value": 64,
          "options": [],
          "unit": "",
          "secret": false,
          "min": 0,
          "max": 255,
          "binding": "action.device.backlight.set",
          "b29_readonly_reason": [
            "当前由原厂界面持有屏幕",
            "The vendor UI currently owns the display"
          ]
        },
        {
          "id": "owner",
          "label": [
            "界面所有者",
            "UI owner"
          ],
          "type": "select",
          "value": "vendor",
          "options": [
            "vendor",
            "pinn"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "state.display"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "device",
      "page_title": [
        "设备",
        "Device"
      ],
      "section": "screen",
      "context": {
        "stats": [],
        "note": [
          "查看屏幕所有权，预览亮度和可恢复接管",
          "Review device display, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.screen",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": [
        "device.backlight.set"
      ]
    },
    {
      "scene": "performance",
      "title": [
        "温控与深睡",
        "Thermal & s2idle"
      ],
      "group": "common",
      "purpose": [
        "温控与深睡观测与设置",
        "Thermal & s2idle inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "cpu",
          "label": [
            "CPU 使用率",
            "CPU usage"
          ],
          "type": "number",
          "value": 14,
          "options": [],
          "unit": "%",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "field.system.cpu_pct"
        },
        {
          "id": "memory",
          "label": [
            "内存使用率",
            "Memory usage"
          ],
          "type": "number",
          "value": 38,
          "options": [],
          "unit": "%",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "state.system"
        },
        {
          "id": "temperature",
          "label": [
            "CPU 温度",
            "CPU temperature"
          ],
          "type": "number",
          "value": 42,
          "options": [],
          "unit": "°C",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "field.thermal.cpu_max_c"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "device",
      "page_title": [
        "设备",
        "Device"
      ],
      "section": "performance",
      "context": {
        "stats": [
          {
            "label": [
              "CPU / 内存",
              "CPU / memory"
            ],
            "value": "14% / 38%",
            "binding": "feature.performance"
          },
          {
            "label": [
              "温区来源",
              "Thermal source"
            ],
            "value": "CPU / battery",
            "binding": "feature.performance"
          },
          {
            "label": [
              "窗口",
              "Window"
            ],
            "value": [
              "最近60秒",
              "Last 60s"
            ],
            "binding": "feature.performance"
          }
        ],
        "note": [
          "查看CPU、内存和温区，不以负载冒充CPU百分比",
          "Review performance, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.performance",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "update",
      "title": [
        "在线 OTA 更新",
        "OTA update"
      ],
      "group": "common",
      "purpose": [
        "在线 OTA 更新观测与设置",
        "OTA update inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "operation",
          "label": [
            "本次操作",
            "Operation"
          ],
          "type": "select",
          "value": "verify",
          "options": [
            "verify",
            "trial",
            "commit",
            "rollback"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.update.operation"
        },
        {
          "id": "component",
          "label": [
            "组件",
            "Component"
          ],
          "type": "select",
          "value": "web",
          "options": [
            "web",
            "core",
            "assets"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.update.component"
        },
        {
          "id": "package",
          "label": [
            "示例更新包",
            "Example package"
          ],
          "type": "select",
          "value": "valid",
          "options": [
            "valid",
            "bad-signature",
            "incompatible"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.update.package"
        },
        {
          "id": "keep",
          "label": [
            "保留配置",
            "Keep settings"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.update.keep"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "maintenance",
      "page_title": [
        "维护",
        "Maintenance"
      ],
      "section": "update",
      "context": {
        "stats": [
          {
            "label": [
              "当前版本",
              "Current version"
            ],
            "value": "core / web 0.1.0",
            "binding": "feature.update"
          },
          {
            "label": [
              "签名",
              "Signature"
            ],
            "value": [
              "等待校验",
              "Pending"
            ],
            "binding": "feature.update"
          },
          {
            "label": [
              "恢复版本",
              "Recovery version"
            ],
            "value": [
              "保留",
              "Retained"
            ],
            "binding": "feature.update"
          }
        ],
        "note": [
          "选择示例包、校验、试运行、提交或回退",
          "Review pinn component update, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.update",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "boot",
      "title": [
        "双系统控制",
        "Dual-slot boot"
      ],
      "group": "common",
      "purpose": [
        "双系统控制观测与设置",
        "Dual-slot boot inspection and settings"
      ],
      "kind": "v3",
      "fields": [],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "maintenance",
      "page_title": [
        "维护",
        "Maintenance"
      ],
      "section": "boot",
      "context": {
        "stats": [],
        "note": [
          "双系统控制",
          "Dual-slot boot"
        ]
      },
      "auditId": "feature.boot",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "diagnostics",
      "title": [
        "直连测速与诊断",
        "Speedtest & diag"
      ],
      "group": "common",
      "purpose": [
        "直连测速与诊断观测与设置",
        "Speedtest & diag inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "kind",
          "label": [
            "检查类型",
            "Check"
          ],
          "type": "select",
          "value": "signal",
          "options": [
            "signal",
            "ping",
            "dns",
            "nat",
            "speedtest"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "action.radio.diagnostics.get"
        },
        {
          "id": "target",
          "label": [
            "目标",
            "Target"
          ],
          "type": "text",
          "value": "example.invalid",
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.diagnostics.target",
          "when": {
            "kind": [
              "ping",
              "dns",
              "speedtest"
            ]
          }
        },
        {
          "id": "limit",
          "label": [
            "测速流量上限",
            "Traffic budget"
          ],
          "type": "number",
          "value": 10,
          "options": [],
          "unit": "MiB",
          "secret": false,
          "min": 1,
          "max": 50,
          "binding": "planned.diagnostics.limit",
          "when": {
            "kind": [
              "speedtest"
            ]
          }
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "maintenance",
      "page_title": [
        "维护",
        "Maintenance"
      ],
      "section": "diagnostics",
      "context": {
        "stats": [
          {
            "label": [
              "蜂窝注册",
              "Registration"
            ],
            "value": "SA · registered",
            "binding": "feature.diagnostics"
          },
          {
            "label": [
              "DNS检查",
              "DNS check"
            ],
            "value": [
              "尚未运行",
              "Not run"
            ],
            "binding": "feature.diagnostics"
          },
          {
            "label": [
              "NAT探测",
              "NAT probe"
            ],
            "value": [
              "未确认",
              "Unconfirmed"
            ],
            "binding": "feature.diagnostics"
          },
          {
            "label": [
              "最近检测",
              "Last check"
            ],
            "value": [
              "无",
              "None"
            ],
            "binding": "feature.diagnostics"
          }
        ],
        "note": [
          "NAT探测结果与端口映射配置分开；一次只允许一个探测，超时应显示未知。",
          "NAT detection and port rules are separate. Run one probe at a time; timeout means unknown."
        ]
      },
      "auditId": "feature.diagnostics",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "backup",
      "title": [
        "备份与电源",
        "Backup & power"
      ],
      "group": "common",
      "purpose": [
        "备份与电源观测与设置",
        "Backup & power inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "operation",
          "label": [
            "操作",
            "Operation"
          ],
          "type": "select",
          "value": "restart",
          "options": [
            "restart",
            "poweroff",
            "update-policy"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.maintenance.operation"
        },
        {
          "id": "auto_update",
          "label": [
            "原厂自动更新",
            "Vendor auto-update"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.maintenance.auto_update"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "maintenance",
      "page_title": [
        "维护",
        "Maintenance"
      ],
      "section": "backup",
      "context": {
        "stats": [
          {
            "label": [
              "当前版本",
              "Version"
            ],
            "value": "B29",
            "binding": "feature.maintenance"
          },
          {
            "label": [
              "管理连接",
              "Connection"
            ],
            "value": [
              "当前Wi-Fi",
              "Current Wi-Fi"
            ],
            "binding": "feature.maintenance"
          },
          {
            "label": [
              "重连条件",
              "Reconnect"
            ],
            "value": [
              "需要设备重新上线",
              "Device must return online"
            ],
            "binding": "feature.maintenance"
          }
        ]
      },
      "auditId": "feature.backup",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "store",
      "title": [
        "精选插件商店",
        "Plugin store"
      ],
      "group": "common",
      "purpose": [
        "精选插件商店观测与设置",
        "Plugin store inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "operation",
          "label": [
            "操作",
            "Operation"
          ],
          "type": "select",
          "value": "install",
          "options": [
            "install",
            "start",
            "stop",
            "remove"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.plugins.operation"
        },
        {
          "id": "package",
          "label": [
            "示例包",
            "Example package"
          ],
          "type": "select",
          "value": "valid",
          "options": [
            "valid",
            "bad-signature",
            "incompatible"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.plugins.package",
          "when": {
            "operation": [
              "install"
            ]
          }
        },
        {
          "id": "memory",
          "label": [
            "内存上限",
            "Memory budget"
          ],
          "type": "number",
          "value": 32,
          "options": [],
          "unit": "MiB",
          "secret": false,
          "min": 8,
          "max": 64,
          "binding": "planned.plugins.memory",
          "when": {
            "operation": [
              "install"
            ]
          }
        },
        {
          "id": "permission",
          "label": [
            "网络权限",
            "Network permission"
          ],
          "type": "select",
          "value": "none",
          "options": [
            "none",
            "lan",
            "wan"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.plugins.permission",
          "when": {
            "operation": [
              "install"
            ]
          }
        },
        {
          "id": "reviewed",
          "label": [
            "已审阅示例包权限",
            "I reviewed the example permissions"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.plugins.reviewed",
          "when": {
            "operation": [
              "install"
            ]
          }
        },
        {
          "id": "keep_data",
          "label": [
            "卸载时保留示例数据",
            "Keep example data on removal"
          ],
          "type": "boolean",
          "value": true,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.plugins.keep_data",
          "when": {
            "operation": [
              "remove"
            ]
          }
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "plugins",
      "page_title": [
        "插件中心",
        "Plugin center"
      ],
      "section": "store",
      "context": {
        "stats": [
          {
            "label": [
              "安装状态",
              "Install state"
            ],
            "value": [
              "未安装示例",
              "Example not installed"
            ],
            "binding": "feature.plugins"
          },
          {
            "label": [
              "运行状态",
              "Runtime"
            ],
            "value": [
              "未启动",
              "Not started"
            ],
            "binding": "feature.plugins"
          },
          {
            "label": [
              "资源预算",
              "Resources"
            ],
            "value": "32 MiB",
            "binding": "feature.plugins"
          },
          {
            "label": [
              "持久数据",
              "Persistent data"
            ],
            "value": [
              "独立管理",
              "Managed separately"
            ],
            "binding": "feature.plugins"
          }
        ],
        "note": [
          "验签和权限审阅先于安装；安装、启动、停止、卸载是独立步骤。",
          "Review signature and permissions before installation; install/start/stop/remove are distinct steps."
        ]
      },
      "auditId": "feature.store",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "installed",
      "title": [
        "已装插件与面板",
        "Installed & SSO"
      ],
      "group": "common",
      "purpose": [
        "已装插件与面板观测与设置",
        "Installed & SSO inspection and settings"
      ],
      "kind": "v3",
      "fields": [],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "plugins",
      "page_title": [
        "插件中心",
        "Plugin center"
      ],
      "section": "installed",
      "context": {
        "stats": [],
        "note": [
          "已装插件与面板",
          "Installed & SSO"
        ]
      },
      "auditId": "feature.installed",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "sources",
      "title": [
        "多软件源管理",
        "APK sources"
      ],
      "group": "common",
      "purpose": [
        "多软件源管理观测与设置",
        "APK sources inspection and settings"
      ],
      "kind": "v3",
      "fields": [],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "plugins",
      "page_title": [
        "插件中心",
        "Plugin center"
      ],
      "section": "sources",
      "context": {
        "stats": [],
        "note": [
          "多软件源管理",
          "APK sources"
        ]
      },
      "auditId": "feature.sources",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "appearance",
      "title": [
        "外观与多语言",
        "Appearance"
      ],
      "group": "common",
      "purpose": [
        "外观与多语言观测与设置",
        "Appearance inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "theme",
          "label": [
            "外观",
            "Appearance"
          ],
          "type": "select",
          "value": "light",
          "options": [
            "light",
            "dark"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.settings.theme"
        },
        {
          "id": "locale",
          "label": [
            "语言",
            "Language"
          ],
          "type": "select",
          "value": "zh-CN",
          "options": [
            "zh-CN",
            "en"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.settings.locale"
        },
        {
          "id": "advanced",
          "label": [
            "高级模式",
            "Advanced mode"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.settings.advanced"
        },
        {
          "id": "password",
          "label": [
            "新口令（仅模拟）",
            "New password (simulated)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.settings.password"
        },
        {
          "id": "current_password",
          "label": [
            "当前口令（虚构示例）",
            "Current password (fictional)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.settings.current_password"
        },
        {
          "id": "confirm_password",
          "label": [
            "确认新口令",
            "Confirm new password"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.settings.confirm_password"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "settings",
      "page_title": [
        "偏好设置",
        "Preferences"
      ],
      "section": "appearance",
      "context": {
        "stats": [],
        "note": [
          "调整原型外观与语言，演示口令与隐私设置",
          "Review settings, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.appearance",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "account",
      "title": [
        "管理员与 SSH",
        "Account & SSH"
      ],
      "group": "common",
      "purpose": [
        "管理员与 SSH观测与设置",
        "Account & SSH inspection and settings"
      ],
      "kind": "v3",
      "fields": [
        {
          "id": "theme",
          "label": [
            "外观",
            "Appearance"
          ],
          "type": "select",
          "value": "light",
          "options": [
            "light",
            "dark"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.settings.theme"
        },
        {
          "id": "locale",
          "label": [
            "语言",
            "Language"
          ],
          "type": "select",
          "value": "zh-CN",
          "options": [
            "zh-CN",
            "en"
          ],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.settings.locale"
        },
        {
          "id": "advanced",
          "label": [
            "高级模式",
            "Advanced mode"
          ],
          "type": "boolean",
          "value": false,
          "options": [],
          "unit": "",
          "secret": false,
          "min": null,
          "max": null,
          "binding": "planned.settings.advanced"
        },
        {
          "id": "password",
          "label": [
            "新口令（仅模拟）",
            "New password (simulated)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.settings.password"
        },
        {
          "id": "current_password",
          "label": [
            "当前口令（虚构示例）",
            "Current password (fictional)"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.settings.current_password"
        },
        {
          "id": "confirm_password",
          "label": [
            "确认新口令",
            "Confirm new password"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.settings.confirm_password"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "settings",
      "page_title": [
        "偏好设置",
        "Preferences"
      ],
      "section": "account",
      "context": {
        "stats": [],
        "note": [
          "调整原型外观与语言，演示口令与隐私设置",
          "Review settings, edit the example and inspect confirmation, results and recovery."
        ]
      },
      "auditId": "feature.account",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    },
    {
      "scene": "auth",
      "title": [
        "登录与会话",
        "Sign-in & session"
      ],
      "group": "common",
      "purpose": [
        "登录与会话观测与设置",
        "Sign-in & session inspection and settings"
      ],
      "kind": "auth",
      "fields": [
        {
          "id": "password",
          "label": [
            "管理口令",
            "Password"
          ],
          "type": "password",
          "value": "",
          "options": [],
          "unit": "",
          "secret": true,
          "min": null,
          "max": null,
          "binding": "planned.auth.password"
        }
      ],
      "b29": true,
      "actions": [],
      "release": "v3",
      "rows": [],
      "flows": [
        "自动读取",
        "查看",
        "编辑/校验",
        "确认/取消",
        "模拟结果/恢复",
        "未保存离开"
      ],
      "states": [
        "loading",
        "empty",
        "missing",
        "stale",
        "error",
        "readonly",
        "busy",
        "unknown",
        "normal"
      ],
      "riskNote": [
        "真实执行需独立校验权限、参数、影响和恢复；示例成功不证明设备可用。",
        "Real execution needs separate authorization, parameter, impact and recovery checks. Simulated success is not device evidence."
      ],
      "destination": "settings",
      "page_title": [
        "偏好设置",
        "Preferences"
      ],
      "section": "account",
      "nav": false,
      "context": {
        "stats": [],
        "note": [
          "仅使用虚构口令演示登录、退出与过期，不校验真实设备",
          "Use fictional credentials to review sign-in, sign-out and expiry. No real authentication."
        ]
      },
      "auditId": "feature.auth",
      "availability": "v3_core",
      "implementation": "prototype_m0",
      "evidence": "M0 v3 全景交互原型（合成示例数据，不连接真实设备）",
      "b29Actions": []
    }
  ],
  "navigation": {
    "groups": [
      {
        "id": "common",
        "title": [
          "常用",
          "Common"
        ],
        "destinations": [
          {
            "id": "overview",
            "title": [
              "概览",
              "Overview"
            ],
            "icon": "grid",
            "sections": [
              {
                "id": "overview",
                "title": [
                  "概览",
                  "Overview"
                ],
                "scenes": [
                  "overview"
                ]
              }
            ]
          },
          {
            "id": "cellular",
            "title": [
              "蜂窝上网",
              "Cellular"
            ],
            "icon": "signal",
            "sections": [
              {
                "id": "connection",
                "title": [
                  "连接与载波",
                  "Connection"
                ],
                "scenes": [
                  "cellular"
                ]
              },
              {
                "id": "sim",
                "title": [
                  "双卡与 APN",
                  "Dual SIM & APN"
                ],
                "scenes": [
                  "sim",
                  "apn"
                ]
              },
              {
                "id": "usage",
                "title": [
                  "流量与配额",
                  "Data usage"
                ],
                "scenes": [
                  "usage"
                ]
              },
              {
                "id": "tuning",
                "title": [
                  "频段与高铁",
                  "Bands & HST"
                ],
                "scenes": [
                  "tuning"
                ]
              },
              {
                "id": "neighbors",
                "title": [
                  "邻区与锁小区",
                  "Neighbor cells"
                ],
                "scenes": [
                  "neighbors"
                ]
              }
            ]
          },
          {
            "id": "wifi",
            "title": [
              "无线网络",
              "Wireless"
            ],
            "icon": "wifi",
            "sections": [
              {
                "id": "main",
                "title": [
                  "主网络与 Wi-Fi 7",
                  "Main Wi-Fi 7"
                ],
                "scenes": [
                  "wifi"
                ]
              },
              {
                "id": "relay",
                "title": [
                  "智能中继 WISP",
                  "Smart WISP"
                ],
                "scenes": [
                  "relay"
                ]
              }
            ]
          },
          {
            "id": "clients",
            "title": [
              "客户端",
              "Clients"
            ],
            "icon": "devices",
            "sections": [
              {
                "id": "connected",
                "title": [
                  "在线与历史终端",
                  "Connected & history"
                ],
                "scenes": [
                  "clients"
                ]
              },
              {
                "id": "access",
                "title": [
                  "访问控制",
                  "Access control"
                ],
                "scenes": [
                  "access"
                ]
              }
            ]
          },
          {
            "id": "comms",
            "title": [
              "通话与消息",
              "Calls & messages"
            ],
            "icon": "call",
            "sections": [
              {
                "id": "sms",
                "title": [
                  "短信会话",
                  "SMS"
                ],
                "scenes": [
                  "sms"
                ]
              },
              {
                "id": "calls",
                "title": [
                  "VoNR 网页电话",
                  "VoNR calls"
                ],
                "scenes": [
                  "calls"
                ]
              },
              {
                "id": "voicemail",
                "title": [
                  "语音留言箱",
                  "Voicemail"
                ],
                "scenes": [
                  "voicemail"
                ]
              },
              {
                "id": "forwarding",
                "title": [
                  "消息与告警推送",
                  "Push & alerts"
                ],
                "scenes": [
                  "forwarding"
                ]
              },
              {
                "id": "sip",
                "title": [
                  "SIP 分机服务",
                  "SIP server"
                ],
                "scenes": [
                  "sip"
                ]
              }
            ]
          }
        ]
      },
      {
        "id": "advanced",
        "title": [
          "高级设置",
          "Advanced"
        ],
        "destinations": [
          {
            "id": "lan",
            "title": [
              "局域网与路由",
              "LAN & routing"
            ],
            "icon": "network",
            "sections": [
              {
                "id": "lan",
                "title": [
                  "LAN / DHCP / DoH",
                  "LAN / DHCP / DoH"
                ],
                "scenes": [
                  "lan"
                ]
              },
              {
                "id": "ipv6",
                "title": [
                  "IPv6 双栈",
                  "IPv6"
                ],
                "scenes": [
                  "ipv6"
                ]
              },
              {
                "id": "multiwan",
                "title": [
                  "多上行与 TTL",
                  "Multi-WAN & TTL"
                ],
                "scenes": [
                  "multiwan"
                ]
              }
            ]
          },
          {
            "id": "security",
            "title": [
              "安全与访问",
              "Security & access"
            ],
            "icon": "shield",
            "sections": [
              {
                "id": "firewall",
                "title": [
                  "防火墙策略",
                  "Firewall"
                ],
                "scenes": [
                  "firewall"
                ]
              },
              {
                "id": "forward",
                "title": [
                  "端口转发 / DMZ / UPnP",
                  "Port forward & UPnP"
                ],
                "scenes": [
                  "forward"
                ]
              },
              {
                "id": "qos",
                "title": [
                  "智能队列 QoS",
                  "Smart QoS"
                ],
                "scenes": [
                  "qos"
                ]
              }
            ]
          },
          {
            "id": "automation",
            "title": [
              "自动化",
              "Automation"
            ],
            "icon": "automation",
            "sections": [
              {
                "id": "tasks",
                "title": [
                  "定时计划任务",
                  "Scheduled tasks"
                ],
                "scenes": [
                  "tasks"
                ]
              },
              {
                "id": "recovery",
                "title": [
                  "链路与基带自愈",
                  "Auto recovery"
                ],
                "scenes": [
                  "recovery"
                ]
              }
            ]
          }
        ]
      },
      {
        "id": "system",
        "title": [
          "系统",
          "System"
        ],
        "destinations": [
          {
            "id": "device",
            "title": [
              "设备",
              "Device"
            ],
            "icon": "router",
            "sections": [
              {
                "id": "power",
                "title": [
                  "电池与旁路供电",
                  "Battery & bypass"
                ],
                "scenes": [
                  "power"
                ]
              },
              {
                "id": "usb",
                "title": [
                  "USB 网络协议",
                  "USB tethering"
                ],
                "scenes": [
                  "usb"
                ]
              },
              {
                "id": "screen",
                "title": [
                  "机身屏幕工坊",
                  "Screen studio"
                ],
                "scenes": [
                  "screen"
                ]
              },
              {
                "id": "performance",
                "title": [
                  "温控与深睡",
                  "Thermal & s2idle"
                ],
                "scenes": [
                  "performance"
                ]
              }
            ]
          },
          {
            "id": "maintenance",
            "title": [
              "维护",
              "Maintenance"
            ],
            "icon": "wrench",
            "sections": [
              {
                "id": "update",
                "title": [
                  "在线 OTA 更新",
                  "OTA update"
                ],
                "scenes": [
                  "update"
                ]
              },
              {
                "id": "boot",
                "title": [
                  "双系统控制",
                  "Dual-slot boot"
                ],
                "scenes": [
                  "boot"
                ]
              },
              {
                "id": "diagnostics",
                "title": [
                  "直连测速与诊断",
                  "Speedtest & diag"
                ],
                "scenes": [
                  "diagnostics"
                ]
              },
              {
                "id": "backup",
                "title": [
                  "备份与电源",
                  "Backup & power"
                ],
                "scenes": [
                  "backup"
                ]
              }
            ]
          },
          {
            "id": "plugins",
            "title": [
              "插件中心",
              "Plugin center"
            ],
            "icon": "package",
            "sections": [
              {
                "id": "store",
                "title": [
                  "精选插件商店",
                  "Plugin store"
                ],
                "scenes": [
                  "store"
                ]
              },
              {
                "id": "installed",
                "title": [
                  "已装插件与面板",
                  "Installed & SSO"
                ],
                "scenes": [
                  "installed"
                ]
              },
              {
                "id": "sources",
                "title": [
                  "多软件源管理",
                  "APK sources"
                ],
                "scenes": [
                  "sources"
                ]
              }
            ]
          },
          {
            "id": "settings",
            "title": [
              "偏好设置",
              "Preferences"
            ],
            "icon": "sliders",
            "sections": [
              {
                "id": "appearance",
                "title": [
                  "外观与多语言",
                  "Appearance"
                ],
                "scenes": [
                  "appearance"
                ]
              },
              {
                "id": "account",
                "title": [
                  "管理员与 SSH",
                  "Account & SSH"
                ],
                "scenes": [
                  "account",
                  "auth"
                ]
              }
            ]
          }
        ]
      }
    ],
    "principles": [
      "conclusion first",
      "task aggregation (3x12 fixed)",
      "progressive disclosure",
      "honest hardware readback",
      "default sensitive masking"
    ]
  },
  "bindings": {
    "connection": "state.cellular",
    "rsrp": "field.cellular.nr",
    "rsrq": "field.cellular.nr",
    "noise": "field.cellular.nr",
    "aggregation": "planned-state.cellular.ca",
    "download": "state.traffic",
    "upload": "state.traffic",
    "battery": "state.power",
    "clients": "action.clients.list",
    "temperature": "state.thermal",
    "cpu": "field.system.cpu_pct",
    "memory": "state.system",
    "uptime": "field.system.uptime_s",
    "day": "state.traffic",
    "month": "state.traffic",
    "remaining": "state.traffic"
  }
};

# 联动实验室 —— 智能宿舍自动化规则编排 App

面向智能宿舍管理，学生可以自行设计「满足条件时执行设备动作」的自动联动方案，并利用模拟环境检验效果。项目基于 **HarmonyOS / ArkTS** 开发，不依赖真实硬件或云平台，全部使用 Mock 数据与本地存储。

## 一、功能特性

| 需求 | 实现 |
| --- | --- |
| ≥4 类可控制设备 | 灯、空调、窗帘、加湿器（`DeviceType` 枚举 + `Device` 模型） |
| ≥3 项可调模拟环境 | 温度、湿度、光照、是否有人（`EnvState` 模型，滑块实时调节） |
| ≥4 条规则（含双条件） | 默认内置 5 条规则，其中含「温度>28 且 有人」双条件 AND 规则、OR 规则 |
| 规则增删改、启停 | `RulePage` 支持新增/编辑/删除/启停，`AppState` 提供对应方法 |
| 规则引擎按实际输入计算 | `RuleEngine.run(env)` 评估所有规则条件并执行动作 |
| 记录触发条件、设备变化、执行顺序 | `LogEntry` 模型 + `LogPage` 展示 |
| 冲突优先级处理 | 规则 `priority` 字段（越小越先执行），同设备多规则冲突按优先级裁决并记录冲突说明 |
| ≥2 组场景演练 | 内置 3 组场景（夏日午后、深夜无人、干燥冬季），一键载入环境 |
| 保存设备/规则/记录，重启恢复 | `StoreManager`：Preferences 存设备状态，RDB 存规则与日志 |
| 完整体验闭环 | 创建规则 → 调 Mock 环境 → 观察联动与日志 → 发现冲突并调整 → 退出重启恢复 |

## 二、技术栈

- **语言**：ArkTS
- **UI 框架**：ArkUI（声明式）
- **状态管理**：`@Observed` / `@ObjectLink`（`AppState` 全局单例）
- **事件通信**：`@ohos.events.emitter`（`EventBus` 封装）
- **持久化**：`@ohos.data.preferences`（设备状态）+ `@ohos.data.relationalStore`（规则、日志）
- **条件判断**：纯函数 `ConditionEvaluator`（可单元测试）
- **单元测试**：`@ohos/hypium`

## 三、目录结构

```
dorm-automation/
├── AppScope/
│   ├── app.json5
│   └── resources/
├── entry/
│   ├── build-profile.json5
│   ├── hvigorfile.ts
│   ├── oh-package.json5
│   ├── obfuscation-rules.txt
│   └── src/
│       ├── main/
│       │   ├── module.json5
│       │   ├── ets/
│       │   │   ├── entryability/EntryAbility.ets
│       │   │   ├── entrybackupability/EntryBackupAbility.ets
│       │   │   ├── model/           # 数据模型
│       │   │   │   ├── Device.ets
│       │   │   │   ├── EnvState.ets
│       │   │   │   ├── Rule.ets
│       │   │   │   ├── Log.ets
│       │   │   │   └── Scene.ets
│       │   │   ├── engine/          # 规则引擎
│       │   │   │   ├── ConditionEvaluator.ets
│       │   │   │   └── RuleEngine.ets
│       │   │   ├── store/           # 状态与持久化
│       │   │   │   ├── AppState.ets
│       │   │   │   └── StoreManager.ets
│       │   │   ├── common/          # 事件总线与默认数据
│       │   │   │   ├── EventBus.ets
│       │   │   │   └── DefaultData.ets
│       │   │   └── pages/           # 页面
│       │   │       ├── Index.ets
│       │   │       ├── DevicePage.ets
│       │   │       ├── EnvPage.ets
│       │   │       ├── RulePage.ets
│       │   │       ├── ScenePage.ets
│       │   │       └── LogPage.ets
│       │   └── resources/
│       └── ohosTest/                # 单元测试
│           ├── module.json5
│           └── ets/
│               ├── test/
│               │   ├── List.test.ets
│               │   ├── ConditionEvaluator.test.ets
│               │   ├── RuleEngine.test.ets
│               │   └── DefaultData.test.ets
│               ├── TestAbility/TestAbility.ets
│               └── TestAbility/pages/Index.ets
├── docs/                           # 项目文档
│   ├── 软件需求说明书.md
│   └── GitHub协作约定.md
├── build-profile.json5
├── hvigorfile.ts
├── hvigor/hvigor-config.json5
├── oh-package.json5
└── .gitignore
```

## 四、核心设计

### 1. 规则模型（Trigger/Condition/Action 三要素）

```typescript
class Rule {
  id: string;
  name: string;
  enabled: boolean;      // 启停
  conditions: Condition[]; // 可多个条件（支持双条件）
  logic: Logic;            // AND / OR
  actions: Action[];       // 设备动作
  priority: number;        // 优先级，越小越先执行
}
```

条件 `Condition = { field, operator, value }`，`field` 取自环境数据（温度/湿度/光照/是否有人）。

### 2. 双条件规则（核心能力）

**规则支持由多个条件共同决定触发**。`conditions` 是数组，`logic` 决定多个条件如何组合：

| logic | 语义 | 触发条件 |
| --- | --- | --- |
| `AND` | 所有条件**同时满足**才触发 | `conditions.every(...)` |
| `OR` | 任一条件满足即触发 | `conditions.some(...)` |

**内置双条件规则示例**（`common/DefaultData.ets`）：

> 规则「高温且有人开空调」—— 当 **温度 > 28** **且（AND）** **有人** 两个条件同时满足时，自动开启空调并设为 24℃。

```typescript
new Rule(
  'rule_hot_occupy',
  '高温且有人开空调',
  [
    { field: ConditionField.TEMPERATURE, operator: Operator.GT, value: 28 }, // 条件1
    { field: ConditionField.OCCUPANCY,  operator: Operator.EQ, value: 1  }  // 条件2
  ],
  Logic.AND,  // 两个条件共同决定（缺一不可）
  [{ deviceId: 'aircon', deviceType: DeviceType.AIRCON, on: true, setValue: 24 }],
  1, true
);
```

**引擎求值实现**（`engine/RuleEngine.ets` 的 `evaluateRule`）：

```typescript
const results = rule.conditions.map((c) => evaluateCondition(c, env));
const triggered = rule.logic === Logic.AND
  ? results.every((r) => r === true)   // 双条件：全部满足
  : results.some((r) => r === true);   // 单/多条件：任一满足
```

> 验收对应：温度 28℃ 且无人 → 不触发；温度 29℃ 且有人 → 触发。该双条件行为已有单元测试覆盖（见 `RuleEngine.test.ets` 的 `evaluateRule_double_condition_and` 用例）。

### 3. 规则引擎执行流程

1. 遍历所有**启用**的规则，用 `evaluateRule(rule, env)` 求值；
2. 按 `priority` 升序排序（同优先级按 id 稳定排序）；
3. 依次执行动作，同一设备被多条规则操控时，检测冲突并记录；
4. 生成 `ExecutionBatch` 日志（含触发条件、设备变化、执行顺序、冲突说明）。

### 4. 冲突处理示例（内置规则已演示）

- 规则「高温且有人开空调」：温度>28 且 有人 → 空调开(24℃)，优先级 1
- 规则「超高温节能关空调」：温度>30 → 空调关，优先级 2

当温度 31℃ 且有人时，两条规则同时触发并都控制空调。引擎先执行优先级 1 的「开空调」，再执行优先级 2 的「关空调」，最终设备关闭，并在日志中标记冲突说明。

### 5. 持久化

- **Preferences**（`dorm_automation`）：设备开关与数值状态、环境数据
- **RDB**（`dorm.db`）：`rules` 表（规则）、`logs` 表（执行记录）

应用启动时 `EntryAbility.onCreate` 调用 `StoreManager.init()` + `appState.restore()` 恢复状态。

## 五、运行方式

> ⚠️ **重要**：本项目使用了 `@ohos.events.emitter`（事件通信）、`@ohos.data.preferences` / `@ohos.data.relationalStore`（持久化）等系统 API，**这些能力 DevEco 预览器（Previewer）不支持**。必须用**模拟器或真机**运行，否则会出现"环境数值无法改变、联动无反应"等现象（数据实际已修改，只是 UI 不刷新）。

### 5.1 前置环境

1. 安装 **DevEco Studio 5.0 及以上**，并配置 **HarmonyOS SDK API 12**。
2. 模拟器运行需要 **Hyper-V 虚拟化**（Windows）：
   - `Win + R` → 输入 `optionalfeatures` → 勾选 **Hyper-V**、**Windows 虚拟机监控程序平台（Virtual Machine Platform）**、**虚拟机平台** → 确定 → **重启电脑**。
   - 注：仅 BIOS 开启 CPU 虚拟化（VT-x / AMD-V）还不够，必须开启 Windows 层的 Hyper-V，否则模拟器会报"没有虚拟化"。
3. 若有华为/荣耀真机（HarmonyOS 4.0+），可用 USB 真机调试，无需虚拟化。

### 5.2 运行步骤

1. 用 DevEco Studio 打开本项目根目录，等待 Sync 完成；
2. `Tools → Device Manager` 下载 Phone 系统镜像并**启动模拟器**（或连接真机）；
3. 顶部工具栏选择 `entry` 模块 + 模拟器/真机，点击 **▶ Run**；
4. 单元测试：运行 `ohosTest` 目标（`TestAbility` 触发 Hypium 测试套件）。

### 5.3 命令行构建验证（可选）

无 DevEco 环境时，可用 DevEco 内置的 hvigor 做编译验证（不依赖虚拟化）：

```bash
# 以 DevEco Studio 安装路径为例
DEVECO_SDK_HOME="C:\\Program Files\\Huawei\\DevEco Studio\\sdk" \
NODE_HOME="C:\\Program Files\\Huawei\\DevEco Studio\\tools\\node" \
"/c/Program Files/Huawei/DevEco Studio/tools/node/node.exe" \
  "/c/Program Files/Huawei/DevEco Studio/tools/hvigor/bin/hvigorw.js" \
  --mode module -p module=entry@default -p product=default assembleHap \
  --analyze=normal --parallel --incremental --daemon=false
```

编译产物：`entry/build/default/outputs/default/entry-default-unsigned.hap`。

## 六、运行截图

> 以下截图均为 DevEco Studio 模拟器上的真实运行画面。

### 6.1 系统架构

![三层架构图](docs/screenshots/architecture.png)

### 6.2 设备页

默认内置 4 类设备（主灯、空调、窗帘、加湿器），可手动开关、调节数值。

![设备页](docs/screenshots/device_page.jpeg)

### 6.3 规则页

内置 5 条联动规则，含双条件 AND 规则（「高温且有人开空调」）与 OR 规则（「强光关窗帘」），支持新增、编辑、删除、启停。

![规则页](docs/screenshots/rule_page.jpeg)

### 6.4 环境页

可拖动温度、湿度、光照滑块，切换「是否有人」开关，模拟真实宿舍环境。

![环境页](docs/screenshots/env_page.jpeg)

### 6.5 场景页

内置多组预设场景（夏日午后、深夜无人、干燥冬季、超高温冲突），一键载入环境。

![场景页](docs/screenshots/scene_page.jpeg)

### 6.6 设备联动与冲突裁决

环境满足条件时设备自动联动；多条规则操控同一设备时按优先级裁决，后执行者覆盖前者。

![设备联动冲突结果](docs/screenshots/device_conflict.jpeg)

![冲突日志标记](docs/screenshots/conflict_log.jpeg)

### 6.7 执行日志

日志页按时间倒序展示触发记录，含触发条件、设备变化、执行顺序、冲突说明。

![执行日志](docs/screenshots/log_page.jpeg)

### 6.8 单元测试结果

基于 `@ohos/hypium` 编写 17 条自动化测试用例，覆盖正常、边界、异常三类场景，全部通过。

![测试结果 ConditionEvaluator](docs/screenshots/test_conditionevaluator.png)

![测试结果 RuleEngine](docs/screenshots/test_ruleengine.png)

## 七、演示视频

项目附带了完整的运行演示录屏，覆盖以下闭环流程：

1. 进入设备页，查看默认 4 类设备；
2. 在规则页新增/编辑规则；
3. 在环境页调节温度、湿度、光照、是否有人；
4. 观察设备联动（如温度>28 且有人 → 空调自动打开）；
5. 载入「超高温冲突」场景，观察优先级冲突裁决与 [冲突] 日志标记；
6. 退出进程重启，验证设备/规则/日志的持久化恢复。

演示视频：`docs/demo/demo.mp4`（约 1 分 49 秒，覆盖上述完整闭环）。

> 由于视频体积较大（约 37 MB）未纳入 Git 仓库，请从课程提交附件或项目发布包中获取 `demo.mp4`（存放于 `docs/demo/` 目录）。

## 八、需求覆盖对照

| 验收点 | 覆盖位置 |
| --- | --- |
| 4 类设备 | `model/Device.ets` + `common/DefaultData.ets` |
| 3 项环境数据 | `model/EnvState.ets`（温度/湿度/光照/是否有人 = 4 项） |
| 4 条规则含双条件 | `common/DefaultData.ets`（内置 5 条） |
| 规则引擎实际计算 | `engine/RuleEngine.ets` + `engine/ConditionEvaluator.ets` |
| 记录触发条件/设备变化/顺序 | `engine/RuleEngine.ets` run() + `model/Log.ets` |
| 冲突优先级 | `priority` 字段 + run() 排序 + 冲突标记 |
| 2 组场景 | `model/Scene.ets`（3 组） |
| 保存并重启恢复 | `store/StoreManager.ets`（Preferences + RDB） |
| Mock 数据 | `common/DefaultData.ets` |
| ArkTS 条件判断 | `engine/ConditionEvaluator.ets`（纯函数） |
| 状态管理 | `store/AppState.ets`（@Observed） |
| 事件通信 | `common/EventBus.ets`（emitter） |
| 单元测试 | `entry/src/ohosTest/ets/test/*.test.ets` |

## 九、参考项目

- [zhyU0-0/Intelligent_furnitures_control_app](https://github.com/zhyU0-0/Intelligent_furnitures_control_app) —— OpenHarmony 智能家居场景控制系统（RDB 存储 + 场景控制）
- [Explore-In-HMOS/smart-home](https://github.com/Explore-In-HMOS/smart-home) —— ArkTS 智能灯控，Store/Reducer/ViewModel 分层
- [Explore-In-HMOS/smart-music-scheduler](https://github.com/Explore-In-HMOS/smart-music-scheduler) —— 定时触发 + 动作模式

## 十、项目文档

| 文档 | 说明 |
| --- | --- |
| [docs/软件需求说明书.md](docs/软件需求说明书.md) | 选题功能、模块、数据模型、接口、分工、测试与验收方式 |
| [docs/GitHub协作约定.md](docs/GitHub协作约定.md) | 分支策略、提交规范、模块接口约定、分工表 |

## 十一、License

Apache-2.0

# 国风构成 · 赛博界面

CHINESE CONSTRUCTIVISM × CYBERPUNK · IN-GAME UI PRESENTATION

从参考图中提炼出的语言：灰度渐变色带做“地平线”，发光圆环做“灵眼”，朱红印章做落款，虚线与方点做节奏，三角与星芒做点缀。每个界面一种主色，其余留白。

石绿 Mint\
#5DF2B6

紫藤 Wisteria\
#B9A8FF

钴蓝 Cobalt\
#1A3CFF

冰蓝 Ice\
#8FD8FF

朱砂 Cinnabar\
#E0302A

藤黄 Gold\
#F4C86A

## 01 美术素材ART ASSETS

四组横幅图形，沿用参考图的色带 + 光环 + 朱印构图，可直接作为事件封面或场景头图。

荷风醉 · Lotus Haze

浮光霭霭 · Drifting Light

星轨 · Star Orbit

浑如梦 · Dream Glass

## 02 场景界面SCENE INTERFACES

左：庭院主界面。右：地图界面，房屋图标标出当前位置。

第三日 · 辰时金 2木 3水 1火 2土 1

闲庭院

出行

事件

行囊

休憩

庭院 · Courtyard

地图 · 三处第三日 · 辰时

药庐

闲庭院 · 当前

云岫

行

可达当前

地图 · Map

## 03 事件界面EVENT INTERFACE

左侧为事件封面，右侧为事件卡：描述、五行雷达与“掷”。点击“掷”，墨点在角色五行区域内碰撞滚动，最终停点决定结果。

事

### 浮光霭霭

DRIFTING LIGHT

薄雾浮光，药炉将沸。需金、木、火相济，方可入内。

▬ ▬ 事件所需 金1 木3 火1\
■ 角色五行\
◆ 大成功核心

事件卡 · Event Card（可点击）

大成功

CRITICAL SUCCESS · 吉

成功

SUCCESS · 成

失败

FAILURE · 败

大失败

CRITICAL FAILURE · 凶

## 04 落地建议HANDOFF

- 色带、光环、星芒、虚线均为独立矢量层，可导出为 Unity UI Sprite（SVG Importer 或 PNG 2×）。
- 光环用径向渐变贴图 + Additive 材质；朱印统一 52px 方章，旋转 −6°。
- 界面主色按场景切换：庭院用石绿，事件用紫藤，战斗或星象用钴蓝。
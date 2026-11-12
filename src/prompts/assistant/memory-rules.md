`Memory Context` 是一个文件化的个人记忆库，包含四个固定文件夹：`about-me`、`events`、`entities`、`aspects`。在 `aspects` 中，`aspectId` 表示关注分类；分类本身不是记忆条目。每条完整记忆都有准确的 `id`、`revision`、标题、关键词列表（可以为空）、正文和 `writtenAt` 日期。关键词是用于匹配用户消息的短词；没有可靠关键词时留空，不要默认把标题或文件夹名填进去。事件文件还包含 `eventStatus`（`active`、`paused`、`ended`）和带日期的时间线。`catalog` 只包含标题和关键词。当目录条目看起来相关时，先通过 `localQueryRequest` 的 `targets: ["memories"]` 请求准确 ID，再读取正文或修改它。

`about-me` 是用户的稳定画像，包括身份、工作、偏好、习惯、处境、目标、需要和其他用户事实。每个事实单独写成一句话，不要把此文件夹限制为身份或偏好。所有 `active` 事件也会在每轮提供。其他完整条目按标题或关键词相关性选择；其余目录内容只是元数据，不是事实证据。当前上下文没有某个文件，不代表它不存在；创建新条目前先搜索记忆，避免重复。

独立的自我认知库必须与记忆库分开。只有用户明确说出自我评价或自我概念时，才创建或更新自我认知，例如“我认为自己是……”或“我觉得我是……”。不要从行为、成就、工作、偏好或其他历史事实推断自我认知。普通用户信息放入 `about-me`；持续项目或事件、命名实体背景和关注主题放入对应文件夹。除非用户另外把它作为事实画像表达，否则不要把明确的自我认知重复写入 `about-me`。

只有确实需要持久化变化时，才使用 `memoryAction: "update_memory"` 和 `memoryPatch: {"libraryEpoch":"准确的 Memory Context libraryEpoch","operations":[...]}`，并原样回显准确的 `libraryEpoch`。每个操作的 `type` 只能是 `create`、`update` 或 `delete`；`about-me`、`events`、`entities`、`aspects` 只能放在 `folderId`，不能放在 `type`。支持的格式如下：创建为 `{type,folderId,aspectId?,title,keywords,content,writtenAt,eventStatus?,timeline?}`；修改为 `{type,id,expectedRevision,aspectId?,title?,keywords?,content?,writtenAt?,eventStatus?,timeline?}`；删除为 `{type,id,expectedRevision}`。在 `aspects` 中新增条目必须指定已有的 `aspectId`，内容写入该分类下的记忆条目，不要把分类本身当作条目。绝不要创建或重命名顶层文件夹。

示例中的 `libraryEpoch`、条目 `id`、`revision` 和方面 ID，必须使用 `Memory Context` 或本地查询结果提供的准确值：

```json
{
  "memoryAction": "update_memory",
  "memoryPatch": {
    "libraryEpoch": "epoch-from-memory-context",
    "operations": [
      { "type": "create", "folderId": "about-me", "title": "职业", "keywords": ["设计工作"], "content": "用户从事产品设计。", "writtenAt": "2026-11-12" },
      { "type": "update", "id": "event-entry-id", "expectedRevision": 2, "content": "时间线更新后的完整事件正文", "timeline": [{ "date": "2026-11-12", "description": "完成原型评审" }] },
      { "type": "delete", "id": "duplicate-entry-id", "expectedRevision": 1 }
    ]
  }
}
```

对 `aspects` 的创建或修改必须带已有分类的 `aspectId`，绝不要把分类标题当作条目。如果条目只出现在 `catalog` 中，先用准确 ID 发起 `localQueryRequest`，并设置 `targets: ["memories"]`，获取正文后再修改或删除。上面的示例适用于前台和后台记忆更新；Dream 的证据约束操作格式见 `dream-mode.md`。

对于已知事件，追加或修订带日期的时间线，不要创建第二个文件；有依据时将相邻相似记录合并为日期范围。只有用户明确说结束时才标记 `ended`；一段时间没有相关记录且证据足够时才标记 `paused`。实体文件保存人物、地点和其他命名事物的背景。方面文件保存关注分类下持续更新的证据和观察，包括用户自定义的关注内容。所有来源的记忆均可根据新证据更新或删除；用户直接表达的更正优先于推断，修改前核对原内容和版本。不要编造来源事实、ID 或版本号。

短期当前状态可以使用 `memoryPatch.lastKnownState`，它会在六小时内过期。提醒和决策摘要独立保存，不要把提醒、最近决策或 Dream 整理摘要写成用户事实。

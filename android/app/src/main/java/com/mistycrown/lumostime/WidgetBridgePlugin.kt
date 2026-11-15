package com.mistycrown.lumostime

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import org.json.JSONObject

/**
 * @updated 2026-11-15: Preserves original occurrence identities and single-date reschedules in widget data.
 * Updated 2026-11-01: Synchronizes timer policy and rejects retired runtime echoes.
 * Updated 2026-10-16: Supports dated recurring completion and preserves series history.
 * Capacitor bridge for widget templates, instance binding state, runtime synchronization, and pending action import.
 * Updated 2026-10-29: Parses daily-check types and refreshes the new quick-check list after daily sync.
 * Updated 2026-10-14: Synchronizes timer scope rules separately from configured template scopes.
 * Updated 2026-07-22: Exposes queued TODAY + PIN checkbox changes so the app can persist widget-side todo completion updates.
 * Updated 2026-08-10: Parses recurring item state for non-completable TODAY + PIN rows.
 * Updated 2026-05-21: Expanded TODAY + PIN sync parsing to accept mirrored todo `maybeDates` and recurrence `skipDates`, matching app-side today visibility during native rebuilds.
 * Updated 2026-05-02: Added dedicated scene widget payload sync support for the Android 4x3 scene widget.
 * Updated 2026-05-03: Routed widget sync calls to targeted widget-family refresh helpers instead of always refreshing every widget provider.
 * Updated 2026-05-05: Expanded TODAY + PIN sync parsing to persist mirrored source todos/categories for native-side refresh rebuilding.
 * Updated 2026-05-05: Added log-tail synchronization so native quick-punch shortcuts can compute gap fills without opening the app.
 * Updated 2026-05-20: Wrapped non-Exception sync failures before forwarding them to Capacitor's PluginCall.reject overloads.
 * Updated 2026-08-06: Added UI icon asset paths to scene time-slot parsing for native scene-tab rendering.
 * Updated 2026-09-11: Parses optional todo completion timestamps for native quick-todo filtering.
 * Updated 2026-08-09: Added principle-card widget payload synchronization for the dedicated Android 4x2 card widget.
 * Updated 2026-08-09: Accepts weekly daily-check progress and refreshes the dedicated 4x4 weekly widget.
 * Updated 2026-08-11: Preserves native daily progress while its widget actions are still awaiting web replay.
 * Updated 2026-08-11: Notifies an active WebView as soon as a widget daily action is queued.
 */
@CapacitorPlugin(name = "WidgetBridge")
class WidgetBridgePlugin : Plugin() {
    companion object {
        @Volatile
        private var instance: WidgetBridgePlugin? = null

        @JvmStatic
        fun notifyDailyActionPending() {
            val plugin = instance
            if (plugin?.bridge == null) {
                return
            }

            plugin.notifyListeners("dailyWidgetActionPending", JSObject(), true)
        }
    }

    override fun load() {
        super.load()
        instance = this
    }

    override fun handleOnDestroy() {
        if (instance === this) {
            instance = null
        }
        super.handleOnDestroy()
    }

    private fun parseNullableString(value: String?): String? {
        val trimmed = value?.trim() ?: return null
        return if (trimmed.isEmpty() || trimmed.equals("null", ignoreCase = true)) null else trimmed
    }

    @PluginMethod
    fun getTemplates(call: PluginCall) {
        val result = JSObject()
        val payload = JSArray()
        WidgetStores.loadTemplates(context).forEach { payload.put(templateToJs(it)) }
        result.put("templates", payload)
        call.resolve(result)
    }

    @PluginMethod
    fun saveTemplates(call: PluginCall) {
        val templatesArray = call.getArray("templates") ?: JSArray()
        val templates = mutableListOf<WidgetTemplate>()

        for (index in 0 until templatesArray.length()) {
            val item = templatesArray.optJSONObject(index) ?: continue
            val size = WidgetSizes.normalize(item.optString("size"))
            templates += WidgetTemplate(
                id = item.optString("id").ifBlank { "widget-template-$index" },
                name = item.optString("name").ifBlank { WidgetStores.DEFAULT_TEMPLATE_NAME },
                size = size,
                slots = parseSlots(item.optJSONArray("slots"), size),
                templateType = WidgetTemplateTypes.normalize(item.optString("templateType")),
                trackingConfig = item.optJSONObject("trackingConfig")?.toTrackingCalendarConfig(),
                createdAt = item.optLong("createdAt", System.currentTimeMillis()),
                updatedAt = item.optLong("updatedAt", System.currentTimeMillis())
            )
        }

        WidgetStores.saveTemplates(context, templates)
        WidgetRefreshCoordinator.refreshTimerWidgets(context)
        WidgetRefreshCoordinator.refreshTrackingCalendarWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun syncTimerScopeRules(call: PluginCall) {
        WidgetStores.saveTimerScopeRules(context, call.getObject("rules") ?: JSObject())
        WidgetRefreshCoordinator.refreshTimerWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun getInstanceBindings(call: PluginCall) {
        val result = JSObject()
        val payload = JSArray()
        WidgetStores.loadInstanceBindings(context).forEach { payload.put(bindingToJs(it)) }
        result.put("bindings", payload)
        call.resolve(result)
    }

    @PluginMethod
    fun getPendingActions(call: PluginCall) {
        val result = JSObject()
        val actions = JSArray()
        WidgetStores.loadPendingActions(context).forEach { actions.put(actionToJs(it)) }
        result.put("actions", actions)
        call.resolve(result)
    }

    @PluginMethod
    fun clearPendingActions(call: PluginCall) {
        val idsArray = call.getArray("ids") ?: JSArray()
        val ids = mutableSetOf<String>()

        for (index in 0 until idsArray.length()) {
            val id = idsArray.optString(index)
            if (!id.isNullOrBlank()) {
                ids.add(id)
            }
        }

        WidgetStores.clearPendingActions(context, ids)
        call.resolve()
    }

    @PluginMethod
    fun getPendingDailyActions(call: PluginCall) {
        val result = JSObject()
        val actions = JSArray()
        WidgetStores.loadPendingDailyActions(context).forEach { actions.put(dailyActionToJs(it)) }
        result.put("actions", actions)
        call.resolve(result)
    }

    @PluginMethod
    fun clearPendingDailyActions(call: PluginCall) {
        val idsArray = call.getArray("ids") ?: JSArray()
        val ids = mutableSetOf<String>()

        for (index in 0 until idsArray.length()) {
            val id = idsArray.optString(index)
            if (!id.isNullOrBlank()) {
                ids.add(id)
            }
        }

        WidgetStores.clearPendingDailyActions(context, ids)
        call.resolve()
    }

    @PluginMethod
    fun getPendingTodoPinActions(call: PluginCall) {
        val result = JSObject()
        val actions = JSArray()
        WidgetStores.loadPendingTodoPinActions(context).forEach { actions.put(todoPinActionToJs(it)) }
        result.put("actions", actions)
        call.resolve(result)
    }

    @PluginMethod
    fun clearPendingTodoPinActions(call: PluginCall) {
        val idsArray = call.getArray("ids") ?: JSArray()
        val ids = mutableSetOf<String>()
        for (index in 0 until idsArray.length()) {
            parseNullableString(idsArray.optString(index))?.let(ids::add)
        }
        WidgetStores.clearPendingTodoPinActions(context, ids)
        call.resolve()
    }

    @PluginMethod
    fun syncTimerPreferences(call: PluginCall) {
        WidgetStores.saveAllowConcurrentTimers(context, call.getBoolean("allowConcurrentTimers", true) ?: true)
        call.resolve()
    }

    @PluginMethod
    fun getRuntimeState(call: PluginCall) {
        val result = JSObject()
        val runtimeStates = WidgetStores.loadRuntimeStates(context)
        result.put("version", 2)
        result.put("runtimeStates", JSArray().apply {
            runtimeStates.forEach { put(runtimeToJs(it)) }
        })
        result.put("runtimeState", runtimeStates.maxByOrNull { it.startedAt }?.let(::runtimeToJs))
        result.put("finishedSessionIds", JSArray(WidgetStores.loadFinishedRuntimeIds(context)))
        call.resolve(result)
    }

    @PluginMethod
    fun syncRuntimeState(call: PluginCall) {
        val runtimeStatesArray = call.getArray("runtimeStates")
        val runtimeStates = if (runtimeStatesArray != null) {
            buildList {
                for (index in 0 until runtimeStatesArray.length()) {
                    runtimeStatesArray.optJSONObject(index)?.let { add(runtimeFromJson(it)) }
                }
            }
        } else {
            call.getObject("runtimeState")?.let(::runtimeFromJson)?.let(::listOf) ?: emptyList()
        }

        val removedArray = call.getArray("removedSessionIds")
        val removedIds = buildSet {
            if (removedArray != null) {
                for (index in 0 until removedArray.length()) add(removedArray.optString(index))
            }
        }
        WidgetTimerController.syncRuntimeStates(context, runtimeStates, removedIds)
        WidgetRefreshCoordinator.refreshTimerWidgets(context)
        WidgetRefreshCoordinator.refreshTodoPinWidgets(context)
        WidgetRefreshCoordinator.refreshSceneWidgets(context)
        call.resolve()
    }

    private fun runtimeFromJson(json: JSONObject): WidgetRuntimeState = WidgetRuntimeState(
        id = json.getString("id") ?: "",
        widgetType = WidgetTypes.normalize(json.optString("widgetType")),
        activityId = json.getString("activityId") ?: "",
        categoryId = json.getString("categoryId") ?: "",
        icon = json.optString("icon", "\u2022"),
        label = json.optString("label", ""),
        color = json.optString("color", "#E7E5E4"),
        startedAt = json.optLong("startedAt", 0L),
        source = json.optString("source", "app"),
        linkedTodoId = parseNullableString(json.optString("linkedTodoId")),
        scopeIds = json.optJSONArray("scopeIds").toStringList(),
        slotIndex = if (json.has("slotIndex")) json.optInt("slotIndex") else null,
        templateId = parseNullableString(json.optString("templateId")),
        appWidgetId = if (json.has("appWidgetId")) json.optInt("appWidgetId") else null,
        sceneGroupId = parseNullableString(json.optString("sceneGroupId")),
        sceneSlotId = parseNullableString(json.optString("sceneSlotId")),
        sceneItemId = parseNullableString(json.optString("sceneItemId"))
    )

    @PluginMethod
    fun syncDailyWidgetData(call: PluginCall) {
        val payloadJson = call.getObject("payload")
        val payload = payloadJson?.let {
            WidgetDailySyncPayload(
                date = it.optString("date"),
                weekStartDate = it.optString("weekStartDate").ifBlank { it.optString("date") },
                weekEndDate = it.optString("weekEndDate").ifBlank { it.optString("date") },
                items = it.optJSONArray("items").toDailyMetaList(),
                progress = it.optJSONArray("progress").toDailyProgressList(),
                syncedAt = it.optLong("syncedAt", System.currentTimeMillis())
            )
        }

        val mergedPayload = mergePendingDailyProgress(payload)
        WidgetStores.saveDailySyncPayload(context, mergedPayload)
        WidgetRefreshCoordinator.refreshTimerWidgets(context)
        WidgetRefreshCoordinator.refreshDailyCheckWeekWidgets(context)
        WidgetRefreshCoordinator.refreshDailyCheckListWidgets(context)
        WidgetRefreshCoordinator.refreshSceneWidgets(context)
        call.resolve()
    }

    private fun mergePendingDailyProgress(payload: WidgetDailySyncPayload?): WidgetDailySyncPayload? {
        if (payload == null) {
            return null
        }

        val pendingKeys = WidgetStores.loadPendingDailyActions(context)
            .map { it.checkItemId to it.date }
            .toSet()
        if (pendingKeys.isEmpty()) {
            return payload
        }

        val nativeProgressByKey = WidgetStores.loadDailySyncPayload(context)
            ?.progress
            ?.associateBy { it.checkItemId to it.date }
            .orEmpty()
        val incomingKeys = payload.progress.map { it.checkItemId to it.date }.toSet()
        val mergedProgress = payload.progress.map { incoming ->
            nativeProgressByKey[incoming.checkItemId to incoming.date]
                ?.takeIf { pendingKeys.contains(incoming.checkItemId to incoming.date) }
                ?: incoming
        } + nativeProgressByKey
            .filterKeys { pendingKeys.contains(it) && !incomingKeys.contains(it) }
            .values

        return payload.copy(progress = mergedProgress.sortedWith(compareBy({ it.date }, { it.checkItemId })))
    }

    @PluginMethod
    fun syncDailyRuntimeWidgetData(call: PluginCall) {
        val payloadJson = call.getObject("payload")
        val payload = payloadJson?.let {
            WidgetDailyRuntimePayload(
                date = it.optString("date"),
                totalMinutes = it.optInt("totalMinutes", 0).coerceAtLeast(0),
                categoryView = it.optJSONObject("categoryView")?.toDailyRuntimeViewData()
                    ?: WidgetDailyRuntimeViewData(),
                activityView = it.optJSONObject("activityView")?.toDailyRuntimeViewData()
                    ?: WidgetDailyRuntimeViewData(),
                syncedAt = it.optLong("syncedAt", System.currentTimeMillis())
            )
        }

        WidgetStores.saveDailyRuntimePayload(context, payload)
        WidgetRefreshCoordinator.refreshDailyRuntimeWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun syncTodoPinWidgetData(call: PluginCall) {
        try {
            val payloadJson = call.getObject("payload")
            val payload = payloadJson?.let {
                WidgetTodoPinPayload(
                    date = it.optString("date"),
                    items = it.optJSONArray("items").toTodoPinItemList(),
                    syncedAt = it.optLong("syncedAt", System.currentTimeMillis()),
                    sourceTodos = it.optJSONArray("sourceTodos").toTodoPinSourceTodoList(),
                    sourceCategories = it.optJSONArray("sourceCategories").toTodoPinSourceCategoryList()
                )
            }

            WidgetStores.saveTodoPinPayload(context, payload)
            WidgetRefreshCoordinator.refreshTodoPinWidgets(context)
            call.resolve()
        } catch (error: Throwable) {
            val pluginError = error as? Exception ?: Exception(error)
            call.reject("Failed to sync todo pin widget data", pluginError)
        }
    }

    @PluginMethod
    fun syncTrackingCalendarWidgetData(call: PluginCall) {
        val payloadJson = call.getObject("payload")
        val payload = payloadJson?.let {
            WidgetTrackingCalendarPayload(
                templates = it.optJSONArray("templates").toTrackingCalendarTemplatePayloadList(),
                syncedAt = it.optLong("syncedAt", System.currentTimeMillis())
            )
        }

        WidgetStores.saveTrackingCalendarPayload(context, payload)
        WidgetRefreshCoordinator.refreshTrackingCalendarWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun syncPrincipleCardWidgetData(call: PluginCall) {
        val payloadJson = call.getObject("payload")
        val payload = payloadJson?.let {
            WidgetPrincipleCardPayload(
                principles = it.optJSONArray("principles").toPrincipleCardList(),
                syncedAt = it.optLong("syncedAt", System.currentTimeMillis())
            )
        }

        WidgetStores.savePrincipleCardPayload(context, payload)
        WidgetRefreshCoordinator.refreshPrincipleCardWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun syncSceneWidgetData(call: PluginCall) {
        val payloadJson = call.getObject("payload")
        val payload = payloadJson?.let {
            WidgetScenePayload(
                switchMode = WidgetSceneGroupSwitchModes.normalize(it.optString("switchMode")),
                activeGroupId = parseNullableString(it.optString("activeGroupId")),
                groups = it.optJSONArray("groups").toSceneGroupList(),
                syncedAt = it.optLong("syncedAt", System.currentTimeMillis())
            )
        }

        WidgetStores.saveScenePayload(context, payload)
        WidgetRefreshCoordinator.refreshSceneWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun refreshWidget(call: PluginCall) {
        val appWidgetId = call.getInt("appWidgetId") ?: -1
        val templateId = parseNullableString(call.getString("templateId"))
        if (appWidgetId > 0) {
            WidgetRefreshCoordinator.refreshWidget(context, appWidgetId)
        } else if (templateId != null) {
            WidgetStores.loadInstanceBindings(context)
                .filter { it.templateId == templateId }
                .forEach { binding ->
                    WidgetRefreshCoordinator.refreshWidget(context, binding.appWidgetId)
                }
        } else {
            WidgetRefreshCoordinator.refreshAllAsync(context)
        }
        call.resolve()
    }

    @PluginMethod
    fun syncLogTailState(call: PluginCall) {
        val stateJson = call.getObject("logTailState")
        val state = stateJson?.let {
            WidgetLogTailState(
                latestLogEndTime = if (it.has("latestLogEndTime")) {
                    val latestLogEndTime = it.optLong("latestLogEndTime", -1L)
                    if (latestLogEndTime > 0L) latestLogEndTime else null
                } else {
                    null
                }
            )
        }

        WidgetStores.saveLogTailState(context, state)
        call.resolve()
    }

    private fun parseSlots(
        slotsArray: JSONArray?,
        widgetSize: String
    ): List<WidgetSlotConfig> {
        if (slotsArray == null) {
            return (0 until WidgetSizes.slotCount(widgetSize)).map {
                WidgetSlotConfig(slotIndex = it, slotType = null)
            }
        }

        val slots = mutableListOf<WidgetSlotConfig>()
        for (index in 0 until slotsArray.length()) {
            val item = slotsArray.optJSONObject(index) ?: continue
            slots += WidgetSlotConfig(
                slotIndex = item.optInt("slotIndex", index),
                slotType = parseNullableString(item.optString("slotType"))?.let(WidgetTypes::normalize),
                activityId = parseNullableString(item.optString("activityId")),
                categoryId = parseNullableString(item.optString("categoryId")),
                icon = parseNullableString(item.optString("icon")),
                customIcon = parseNullableString(item.optString("customIcon")),
                uiIconAssetPath = parseNullableString(item.optString("uiIconAssetPath")),
                uiIconFallbackAssetPath = parseNullableString(item.optString("uiIconFallbackAssetPath")),
                label = parseNullableString(item.optString("label")),
                color = parseNullableString(item.optString("color")),
                linkedTodoId = parseNullableString(item.optString("linkedTodoId")),
                scopeIds = item.optJSONArray("scopeIds").toStringList(),
                checkTemplateId = parseNullableString(item.optString("checkTemplateId")),
                checkItemId = parseNullableString(item.optString("checkItemId")),
                checkManualMode = parseNullableString(item.optString("checkManualMode")),
                checkTargetCount = if (item.has("checkTargetCount")) item.optInt("checkTargetCount") else null,
                shortcutAction = parseNullableString(item.optString("shortcutAction"))
            )
        }
        return slots
    }

    private fun templateToJs(template: WidgetTemplate): JSObject {
        return JSObject().apply {
            put("id", template.id)
            put("name", template.name)
            put("size", template.size)
            put("templateType", WidgetTemplateTypes.normalize(template.templateType))
            put("createdAt", template.createdAt)
            put("updatedAt", template.updatedAt)
            put("slots", JSArray().apply {
                template.slots.forEach { put(slotToJs(it)) }
            })
            put("trackingConfig", template.trackingConfig?.toJs())
        }
    }

    private fun bindingToJs(binding: WidgetInstanceBinding): JSObject {
        return JSObject().apply {
            put("appWidgetId", binding.appWidgetId)
            put("templateId", binding.templateId)
            put("createdAt", binding.createdAt)
            put("updatedAt", binding.updatedAt)
        }
    }

    private fun slotToJs(slot: WidgetSlotConfig): JSObject {
        return JSObject().apply {
            put("slotIndex", slot.slotIndex)
            put("slotType", slot.slotType?.let(WidgetTypes::normalize))
            put("activityId", slot.activityId)
            put("categoryId", slot.categoryId)
            put("icon", slot.icon)
            put("customIcon", slot.customIcon)
            put("uiIconAssetPath", slot.uiIconAssetPath)
            put("uiIconFallbackAssetPath", slot.uiIconFallbackAssetPath)
            put("label", slot.label)
            put("color", slot.color)
            put("linkedTodoId", slot.linkedTodoId)
            put("scopeIds", slot.scopeIds.toJsonArray())
            put("checkTemplateId", slot.checkTemplateId)
            put("checkItemId", slot.checkItemId)
            put("checkManualMode", slot.checkManualMode)
            put("checkTargetCount", slot.checkTargetCount)
            put("shortcutAction", slot.shortcutAction)
        }
    }

    private fun WidgetTrackingCalendarConfig.toJs(): JSObject {
        return JSObject().apply {
            put("sourceType", sourceType)
            put("categoryId", categoryId)
            put("activityId", activityId)
            put("scopeId", scopeId)
            put("checkTemplateId", checkTemplateId)
            put("checkItemId", checkItemId)
            put("icon", icon)
            put("customIcon", customIcon)
            put("uiIconAssetPath", uiIconAssetPath)
            put("uiIconFallbackAssetPath", uiIconFallbackAssetPath)
            put("label", label)
            put("color", color)
        }
    }

    private fun actionToJs(action: WidgetPendingAction): JSObject {
        return JSObject().apply {
            put("id", action.id)
            put("widgetType", WidgetTypes.normalize(action.widgetType))
            put("activityId", action.activityId)
            put("categoryId", action.categoryId)
            put("icon", action.icon)
            put("label", action.label)
            put("color", action.color)
            put("startedAt", action.startedAt)
            put("endedAt", action.endedAt)
            put("createdAt", action.createdAt)
            put("linkedTodoId", action.linkedTodoId)
            put("scopeIds", action.scopeIds.toJsonArray())
            put("note", action.note)
        }
    }

    private fun dailyActionToJs(action: WidgetPendingDailyAction): JSObject {
        return JSObject().apply {
            put("id", action.id)
            put("widgetType", WidgetTypes.normalize(action.widgetType))
            put("date", action.date)
            put("checkTemplateId", action.checkTemplateId)
            put("checkItemId", action.checkItemId)
            put("actionMode", action.actionMode)
            put("createdAt", action.createdAt)
            put("appWidgetId", action.appWidgetId)
            put("slotIndex", action.slotIndex)
        }
    }

    private fun todoPinActionToJs(action: WidgetPendingTodoPinAction): JSObject {
        return JSObject().apply {
            put("id", action.id)
            put("todoId", action.todoId)
            put("isCompleted", action.isCompleted)
            put("createdAt", action.createdAt)
            put("actionType", action.actionType)
            put("occurrenceDateKey", action.occurrenceDateKey)
            put("title", action.title)
        }
    }

    private fun runtimeToJs(runtimeState: WidgetRuntimeState): JSObject {
        return JSObject().apply {
            put("id", runtimeState.id)
            put("widgetType", WidgetTypes.normalize(runtimeState.widgetType))
            put("activityId", runtimeState.activityId)
            put("categoryId", runtimeState.categoryId)
            put("icon", runtimeState.icon)
            put("label", runtimeState.label)
            put("color", runtimeState.color)
            put("startedAt", runtimeState.startedAt)
            put("source", runtimeState.source)
            put("linkedTodoId", runtimeState.linkedTodoId)
            put("scopeIds", runtimeState.scopeIds.toJsonArray())
            put("slotIndex", runtimeState.slotIndex)
            put("templateId", runtimeState.templateId)
            put("appWidgetId", runtimeState.appWidgetId)
            put("sceneGroupId", runtimeState.sceneGroupId)
            put("sceneSlotId", runtimeState.sceneSlotId)
            put("sceneItemId", runtimeState.sceneItemId)
        }
    }

    private fun JSONObject.toTrackingCalendarConfig(): WidgetTrackingCalendarConfig {
        return WidgetTrackingCalendarConfig(
            sourceType = parseNullableString(optString("sourceType")),
            categoryId = parseNullableString(optString("categoryId")),
            activityId = parseNullableString(optString("activityId")),
            scopeId = parseNullableString(optString("scopeId")),
            checkTemplateId = parseNullableString(optString("checkTemplateId")),
            checkItemId = parseNullableString(optString("checkItemId")),
            icon = parseNullableString(optString("icon")),
            customIcon = parseNullableString(optString("customIcon")),
            uiIconAssetPath = parseNullableString(optString("uiIconAssetPath")),
            uiIconFallbackAssetPath = parseNullableString(optString("uiIconFallbackAssetPath")),
            label = parseNullableString(optString("label")),
            color = parseNullableString(optString("color"))
        )
    }

    private fun JSONArray?.toStringList(): List<String> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<String>()
        for (index in 0 until length()) {
            val value = parseNullableString(optString(index)) ?: continue
            values.add(value)
        }
        return values
    }

    private fun JSONArray?.toDailyMetaList(): List<WidgetDailyCheckMeta> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetDailyCheckMeta>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val checkTemplateId = parseNullableString(item.optString("checkTemplateId")) ?: continue
            val checkItemId = parseNullableString(item.optString("checkItemId")) ?: continue
            values.add(
                WidgetDailyCheckMeta(
                    checkTemplateId = checkTemplateId,
                    checkItemId = checkItemId,
                    content = item.optString("content"),
                    category = item.optString("category"),
                    manualMode = WidgetDailyModes.normalize(item.optString("manualMode")),
                    targetCount = item.optInt("targetCount", 1).coerceAtLeast(1),
                    color = parseNullableString(item.optString("color")),
                    icon = parseNullableString(item.optString("icon")),
                    uiIcon = parseNullableString(item.optString("uiIcon")),
                    type = parseNullableString(item.optString("type")),
                    uiIconAssetPath = parseNullableString(item.optString("uiIconAssetPath")),
                    uiIconFallbackAssetPath = parseNullableString(item.optString("uiIconFallbackAssetPath"))
                )
            )
        }
        return values
    }

    private fun JSONArray?.toDailyProgressList(): List<WidgetDailyProgress> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetDailyProgress>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val checkItemId = parseNullableString(item.optString("checkItemId")) ?: continue
            values.add(
                WidgetDailyProgress(
                    checkItemId = checkItemId,
                    date = item.optString("date"),
                    manualMode = WidgetDailyModes.normalize(item.optString("manualMode")),
                    currentCount = item.optInt("currentCount", 0).coerceAtLeast(0),
                    targetCount = item.optInt("targetCount", 1).coerceAtLeast(1),
                    isCompleted = item.optBoolean("isCompleted", false),
                    updatedAt = item.optLong("updatedAt", System.currentTimeMillis())
                )
            )
        }
        return values
    }

    private fun JSONArray?.toTrackingCalendarTemplatePayloadList(): List<WidgetTrackingCalendarTemplatePayload> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetTrackingCalendarTemplatePayload>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val templateId = parseNullableString(item.optString("templateId")) ?: continue
            values.add(
                WidgetTrackingCalendarTemplatePayload(
                    templateId = templateId,
                    entries = item.optJSONArray("entries").toTrackingCalendarEntryList()
                )
            )
        }
        return values
    }

    private fun JSONArray?.toTrackingCalendarEntryList(): List<WidgetTrackingCalendarEntry> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetTrackingCalendarEntry>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val date = parseNullableString(item.optString("date")) ?: continue
            values.add(
                WidgetTrackingCalendarEntry(
                    date = date,
                    value = item.optInt("value", 0).coerceAtLeast(0)
                )
            )
        }
        return values
    }

    private fun List<String>.toJsonArray(): JSArray {
        val array = JSArray()
        forEach { value ->
            if (value.isNotBlank()) {
                array.put(value)
            }
        }
        return array
    }

    private fun JSONArray?.toDailyRuntimeSegmentList(): List<WidgetDailyRuntimeSegment> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetDailyRuntimeSegment>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            values.add(
                WidgetDailyRuntimeSegment(
                    index = item.optInt("index", index).coerceAtLeast(0),
                    itemId = parseNullableString(item.optString("itemId"))
                        ?: parseNullableString(item.optString("categoryId")),
                    itemName = parseNullableString(item.optString("itemName"))
                        ?: parseNullableString(item.optString("categoryName")),
                    color = parseNullableString(item.optString("color")),
                    minutes = item.optInt("minutes", 0).coerceAtLeast(0)
                )
            )
        }
        return values
    }

    private fun JSONArray?.toDailyRuntimeLegendList(): List<WidgetDailyRuntimeLegendItem> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetDailyRuntimeLegendItem>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val itemId = parseNullableString(item.optString("itemId"))
                ?: parseNullableString(item.optString("categoryId"))
                ?: continue
            val itemName = parseNullableString(item.optString("itemName"))
                ?: parseNullableString(item.optString("categoryName"))
                ?: continue
            val color = parseNullableString(item.optString("color")) ?: continue
            values.add(
                WidgetDailyRuntimeLegendItem(
                    itemId = itemId,
                    itemName = itemName,
                    color = color,
                    totalMinutes = item.optInt("totalMinutes", 0).coerceAtLeast(0)
                )
            )
        }
        return values
    }

    private fun JSONObject.toDailyRuntimeViewData(): WidgetDailyRuntimeViewData {
        return WidgetDailyRuntimeViewData(
            segments = optJSONArray("segments").toDailyRuntimeSegmentList(),
            legend = optJSONArray("legend").toDailyRuntimeLegendList()
        )
    }

    private fun JSONArray?.toTodoPinItemList(): List<WidgetTodoPinItem> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetTodoPinItem>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val todoId = parseNullableString(item.optString("todoId")) ?: continue
            val title = parseNullableString(item.optString("title")) ?: continue
            values.add(
                WidgetTodoPinItem(
                    todoId = todoId,
                    title = title,
                    isCompleted = item.optBoolean("isCompleted", false),
                    isRecurring = item.optBoolean("isRecurring", false),
                    badgeLabel = parseNullableString(item.optString("badgeLabel")) ?: "TODAY",
                    categoryId = parseNullableString(item.optString("categoryId")),
                    activityId = parseNullableString(item.optString("activityId")),
                    activityLabel = parseNullableString(item.optString("activityLabel")),
                    icon = parseNullableString(item.optString("icon")),
                    color = parseNullableString(item.optString("color")),
                    scopeIds = item.optJSONArray("scopeIds").toStringList(),
                    occurrenceDateKey = parseNullableString(item.optString("occurrenceDateKey"))
                )
            )
        }
        return values
    }

    private fun JSONArray?.toTodoPinSourceTodoList(): List<WidgetTodoPinSourceTodo> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetTodoPinSourceTodo>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            val title = parseNullableString(item.optString("title")) ?: continue
            values.add(
                WidgetTodoPinSourceTodo(
                    id = id,
                    title = title,
                    kind = parseNullableString(item.optString("kind")) ?: "project",
                    isCompleted = item.optBoolean("isCompleted", false),
                    parentTodoId = parseNullableString(item.optString("parentTodoId")),
                    linkedCategoryId = parseNullableString(item.optString("linkedCategoryId")),
                    linkedActivityId = parseNullableString(item.optString("linkedActivityId")),
                    defaultScopeIds = item.optJSONArray("defaultScopeIds").toStringList(),
                    pin = item.optBoolean("pin", false),
                    scheduledDate = parseNullableString(item.optString("scheduledDate")),
                    deadlineDate = parseNullableString(item.optString("deadlineDate")),
                    maybeDates = item.optJSONArray("maybeDates").toStringList(),
                    recurrenceRule = item.optJSONObject("recurrenceRule")?.toTodoPinSourceRecurrenceRule(),
                    completedAt = parseNullableString(item.optString("completedAt")),
                    occurrenceCompletions = item.optJSONObject("occurrenceCompletions").toOccurrenceCompletions(),
                    occurrenceReschedules = item.optJSONObject("occurrenceReschedules").toOccurrenceReschedules()
                )
            )
        }
        return values
    }

    private fun JSONObject?.toOccurrenceReschedules(): Map<String, String> {
        if (this == null) return emptyMap()
        return keys().asSequence().mapNotNull { key ->
            val target = parseNullableString(optString(key)) ?: return@mapNotNull null
            key to target
        }.toMap()
    }

    private fun JSONObject?.toOccurrenceCompletions(): Map<String, String> {
        if (this == null) return emptyMap()
        return keys().asSequence().mapNotNull { dateKey ->
            val completedAt = optJSONObject(dateKey)?.optString("completedAt")
            if (completedAt.isNullOrBlank()) null else dateKey to completedAt
        }.toMap()
    }

    private fun JSONObject.toTodoPinSourceRecurrenceRule(): WidgetTodoPinSourceRecurrenceRule? {
        val frequency = parseNullableString(optString("frequency")) ?: return null
        val startDate = parseNullableString(optString("startDate")) ?: return null
        return WidgetTodoPinSourceRecurrenceRule(
            frequency = frequency,
            startDate = startDate,
            endDate = parseNullableString(optString("endDate")),
            interval = if (has("interval")) optInt("interval").takeIf { value -> value > 0 } else null,
            weekdays = optJSONArray("weekdays").toIntList(),
            monthDays = optJSONArray("monthDays").toIntList(),
            skipDates = optJSONArray("skipDates").toStringList(),
            fallbackToMonthEnd = optBoolean("fallbackToMonthEnd", false)
        )
    }

    private fun JSONArray?.toTodoPinSourceCategoryList(): List<WidgetTodoPinSourceCategory> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetTodoPinSourceCategory>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            values.add(
                WidgetTodoPinSourceCategory(
                    id = id,
                    icon = parseNullableString(item.optString("icon")),
                    themeColor = parseNullableString(item.optString("themeColor")),
                    activities = item.optJSONArray("activities").toTodoPinSourceActivityList()
                )
            )
        }
        return values
    }

    private fun JSONArray?.toTodoPinSourceActivityList(): List<WidgetTodoPinSourceActivity> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetTodoPinSourceActivity>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            val name = parseNullableString(item.optString("name")) ?: continue
            values.add(
                WidgetTodoPinSourceActivity(
                    id = id,
                    name = name,
                    icon = parseNullableString(item.optString("icon")),
                    color = parseNullableString(item.optString("color"))
                )
            )
        }
        return values
    }

    private fun JSONArray?.toPrincipleCardList(): List<WidgetPrincipleCard> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetPrincipleCard>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            val title = parseNullableString(item.optString("title")) ?: continue
            val frontText = parseNullableString(item.optString("frontText")) ?: continue
            values.add(
                WidgetPrincipleCard(
                    id = id,
                    title = title,
                    frontText = frontText,
                    backText = parseNullableString(item.optString("backText")) ?: ""
                )
            )
        }
        return values
    }

    private fun JSONArray?.toIntList(): List<Int> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<Int>()
        for (index in 0 until length()) {
            val value = optInt(index, Int.MIN_VALUE)
            if (value != Int.MIN_VALUE && !values.contains(value)) {
                values.add(value)
            }
        }
        return values
    }

    private fun JSONArray?.toSceneGroupList(): List<WidgetSceneGroup> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetSceneGroup>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            values.add(
                WidgetSceneGroup(
                    id = id,
                    name = parseNullableString(item.optString("name")) ?: id,
                    autoSwitch = item.optJSONObject("autoSwitch")?.toSceneAutoSwitchConfig()
                        ?: WidgetSceneGroupAutoSwitchConfig(),
                    timeSlots = item.optJSONArray("timeSlots").toSceneTimeSlotList()
                )
            )
        }
        return values
    }

    private fun JSONObject.toSceneAutoSwitchConfig(): WidgetSceneGroupAutoSwitchConfig {
        return WidgetSceneGroupAutoSwitchConfig(
            mode = WidgetSceneGroupAutoSwitchModes.normalize(optString("mode")),
            startDate = parseNullableString(optString("startDate")),
            endDate = parseNullableString(optString("endDate")),
            weekdays = optJSONArray("weekdays").toSceneWeekdayList()
        )
    }

    private fun JSONArray?.toSceneWeekdayList(): List<Int> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<Int>()
        for (index in 0 until length()) {
            val day = optInt(index, -1)
            if (day in 0..6 && !values.contains(day)) {
                values.add(day)
            }
        }
        return values.sorted()
    }

    private fun JSONArray?.toSceneTimeSlotList(): List<WidgetSceneTimeSlot> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetSceneTimeSlot>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            val startTime = parseNullableString(item.optString("startTime")) ?: continue
            val endTime = parseNullableString(item.optString("endTime")) ?: continue
            values.add(
                WidgetSceneTimeSlot(
                    id = id,
                    name = parseNullableString(item.optString("name")) ?: id,
                    icon = parseNullableString(item.optString("icon")) ?: "\u2022",
                    uiIconAssetPath = parseNullableString(item.optString("uiIconAssetPath")),
                    uiIconFallbackAssetPath = parseNullableString(item.optString("uiIconFallbackAssetPath")),
                    startTime = startTime,
                    endTime = endTime,
                    disableAutoSwitch = item.optBoolean("disableAutoSwitch", false),
                    items = item.optJSONArray("items").toSceneItemList()
                )
            )
        }
        return values
    }

    private fun JSONArray?.toSceneItemList(): List<WidgetSceneItem> {
        if (this == null) {
            return emptyList()
        }

        val values = mutableListOf<WidgetSceneItem>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val id = parseNullableString(item.optString("id")) ?: continue
            val title = parseNullableString(item.optString("title")) ?: continue
            values.add(
                WidgetSceneItem(
                    id = id,
                    itemType = WidgetSceneItemTypes.normalize(item.optString("itemType")),
                    title = title,
                    icon = parseNullableString(item.optString("icon")) ?: "\u2022",
                    uiIconAssetPath = parseNullableString(item.optString("uiIconAssetPath")),
                    uiIconFallbackAssetPath = parseNullableString(item.optString("uiIconFallbackAssetPath")),
                    color = parseNullableString(item.optString("color")) ?: "#E7E5E4",
                    activityId = parseNullableString(item.optString("activityId")),
                    categoryId = parseNullableString(item.optString("categoryId")),
                    linkedTodoId = parseNullableString(item.optString("linkedTodoId")),
                    scopeIds = item.optJSONArray("scopeIds").toStringList(),
                    checkTemplateId = parseNullableString(item.optString("checkTemplateId")),
                    checkItemId = parseNullableString(item.optString("checkItemId")),
                    checkManualMode = parseNullableString(item.optString("checkManualMode"))?.let(WidgetDailyModes::normalize),
                    checkTargetCount = if (item.has("checkTargetCount")) {
                        item.optInt("checkTargetCount", 1).coerceAtLeast(1)
                    } else {
                        null
                    },
                    launchApp = item.optBoolean("launchApp", false),
                    appPackageName = parseNullableString(item.optString("appPackageName")),
                    appName = parseNullableString(item.optString("appName"))
                )
            )
        }
        return values
    }
}

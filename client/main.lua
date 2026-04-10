local resourceName = GetCurrentResourceName()

local editorOpen = false
local markerPlaced = false
local markerState = nil

local function notify(message)
    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(message)
    EndTextCommandThefeedPostTicker(false, false)
end

local function cloneTable(source)
    local copy = {}

    for key, value in pairs(source) do
        copy[key] = value
    end

    return copy
end

local function toNumber(value, fallback)
    local parsed = tonumber(value)
    if parsed == nil then
        return fallback
    end

    return parsed + 0.0
end

local function toBool(value, fallback)
    if type(value) == 'boolean' then
        return value
    end

    if value == 'true' or value == 1 or value == '1' then
        return true
    end

    if value == 'false' or value == 0 or value == '0' then
        return false
    end

    return fallback
end

local function hexToRgb(hex)
    local cleaned = type(hex) == 'string' and hex:gsub('#', '') or '00C8FF'

    if #cleaned ~= 6 then
        cleaned = '00C8FF'
    end

    local r = tonumber(cleaned:sub(1, 2), 16) or 0
    local g = tonumber(cleaned:sub(3, 4), 16) or 200
    local b = tonumber(cleaned:sub(5, 6), 16) or 255

    return r, g, b
end

local function formatNumber(value)
    if value == math.floor(value) then
        return string.format('%.1f', value)
    end

    return string.format('%.3f', value):gsub('0+$', ''):gsub('%.$', '.0')
end

local function buildCode(state)
    local r, g, b = hexToRgb(state.hex)

    return table.concat({
        'DrawMarker(',
        ('    %s,'):format(state.type),
        ('    %s, %s, %s,'):format(formatNumber(state.x), formatNumber(state.y), formatNumber(state.z)),
        '    0.0, 0.0, 0.0,',
        '    0.0, 0.0, 0.0,',
        ('    %s, %s, %s,'):format(formatNumber(state.scaleX), formatNumber(state.scaleY), formatNumber(state.scaleZ)),
        ('    %s, %s, %s, %s,'):format(r, g, b, state.alpha),
        ('    %s, %s, 2, %s,'):format(
            state.bobUpAndDown and 'true' or 'false',
            state.faceCamera and 'true' or 'false',
            state.rotate and 'true' or 'false'
        ),
        '    nil, nil, false',
        ')'
    }, '\n')
end

local function syncUi()
    if not editorOpen or not markerState then
        return
    end

    SendNUIMessage({
        action = 'syncState',
        state = markerState,
        code = buildCode(markerState),
        resource = resourceName
    })
end

local function closeEditor()
    editorOpen = false
    SetNuiFocus(false, false)

    SendNUIMessage({
        action = 'closeEditor'
    })
end

local function openEditor()
    if not markerPlaced or not markerState then
        notify('Use /marker p to set the position before opening the panel.')
        return
    end

    editorOpen = true
    SetNuiFocus(true, true)

    SendNUIMessage({
        action = 'openEditor',
        state = markerState,
        code = buildCode(markerState),
        resource = resourceName
    })
end

local function placeMarkerAtPlayer()
    local coords = GetEntityCoords(PlayerPedId())
    local state = cloneTable(Config.DefaultMarker)

    state.x = coords.x + 0.0
    state.y = coords.y + 0.0
    state.z = coords.z + 0.0

    markerState = state
    markerPlaced = true

    notify('Marker position saved. Now use /marker to open the panel.')

    if editorOpen then
        syncUi()
    end
end

local function updateState(payload)
    local nextState = cloneTable(markerState or Config.DefaultMarker)

    nextState.type = math.max(0, math.min(43, math.floor(toNumber(payload.type, nextState.type))))
    nextState.x = toNumber(payload.x, nextState.x)
    nextState.y = toNumber(payload.y, nextState.y)
    nextState.z = toNumber(payload.z, nextState.z)
    nextState.scaleX = math.max(0.01, toNumber(payload.scaleX, nextState.scaleX))
    nextState.scaleY = math.max(0.01, toNumber(payload.scaleY, nextState.scaleY))
    nextState.scaleZ = math.max(0.01, toNumber(payload.scaleZ, nextState.scaleZ))
    nextState.hex = type(payload.hex) == 'string' and payload.hex or nextState.hex
    nextState.alpha = math.min(255, math.max(0, math.floor(toNumber(payload.alpha, nextState.alpha))))
    nextState.bobUpAndDown = toBool(payload.bobUpAndDown, nextState.bobUpAndDown)
    nextState.faceCamera = toBool(payload.faceCamera, nextState.faceCamera)
    nextState.rotate = toBool(payload.rotate, nextState.rotate)

    markerState = nextState
end

RegisterCommand(Config.CommandName, function(_, args)
    local subcommand = args[1]

    if subcommand == 'p' then
        placeMarkerAtPlayer()
        return
    end

    if editorOpen then
        closeEditor()
        return
    end

    openEditor()
end, false)

RegisterNUICallback('updateMarker', function(data, cb)
    updateState(data or {})
    syncUi()

    cb({
        ok = true,
        code = buildCode(markerState)
    })
end)

RegisterNUICallback('copyCode', function(_, cb)
    cb({
        ok = true,
        code = markerState and buildCode(markerState) or ''
    })
end)

RegisterNUICallback('closeEditor', function(_, cb)
    closeEditor()
    cb({ ok = true })
end)

AddEventHandler('onResourceStop', function(stoppedResource)
    if stoppedResource ~= resourceName then
        return
    end

    SetNuiFocus(false, false)
end)

CreateThread(function()
    while true do
        if markerPlaced and markerState then
            local r, g, b = hexToRgb(markerState.hex)

            DrawMarker(
                markerState.type,
                markerState.x, markerState.y, markerState.z,
                0.0, 0.0, 0.0,
                0.0, 0.0, 0.0,
                markerState.scaleX, markerState.scaleY, markerState.scaleZ,
                r, g, b, markerState.alpha,
                markerState.bobUpAndDown, markerState.faceCamera, 2, markerState.rotate,
                nil, nil, false
            )

            if editorOpen then
                DisableControlAction(0, 1, true)
                DisableControlAction(0, 2, true)
                DisableControlAction(0, 24, true)
                DisableControlAction(0, 25, true)
                DisableControlAction(0, 322, true)
            end

            Wait(0)
        else
            Wait(250)
        end
    end
end)

CreateThread(function()
    while true do
        if editorOpen and IsControlJustReleased(0, 322) then
            closeEditor()
        end

        Wait(editorOpen and 0 or 250)
    end
end)

-- ============================================================
--  Integração NUI: streamer
-- ============================================================
--
-- Este arquivo implementa o contrato completo consumido pelo frontend.
-- Os dados abaixo são demonstrativos e ficam somente na memória do client.
-- Substitua o estado local pelas integrações reais do seu framework/server,
-- preservando os mesmos formatos de request e response documentados aqui.
--
-- O callback externo "Theme" não é registrado neste resource: o frontend
-- chama https://vrp/Theme explicitamente.

local function SendInterfaceMessage(Action, Payload)
    SendNUIMessage({
        Action = Action,
        Payload = Payload
    })
end

-- ============================================================
--  Estado demonstrativo
-- ============================================================

local Users = {
    { Passport = 101, Name = "Jogador Exemplo" },
    { Passport = 202, Name = "Streamer Exemplo" },
    { Passport = 303, Name = "Criador Exemplo" }
}

local Shop = {
    Points = 2450,
    Items = {
        {
            Id = 1,
            Name = "Veículo exclusivo",
            Description = "Resgate um veículo especial para usar na cidade.",
            Price = 1200,
            Remaining = 3
        },
        {
            Id = 2,
            Name = "Caixa misteriosa",
            Description = "Uma seleção surpresa de itens e recompensas.",
            Price = 350
            -- Remaining ausente significa estoque ilimitado.
        },
        {
            Id = 3,
            Name = "Tag personalizada",
            Description = "Destaque seu nome com uma tag exclusiva.",
            Price = 800,
            Remaining = 0
        }
    }
}

local Ranking = {
    {
        Passport = 202,
        Name = "Streamer Exemplo",
        Minutes = 985, -- tempo total de transmissão em minutos
        Points = 2450
    },
    {
        Passport = 101,
        Name = "Jogador Exemplo",
        Minutes = 734,
        Points = 1980
    },
    {
        Passport = 303,
        Name = "Criador Exemplo",
        Minutes = 412,
        Points = 1320
    }
}

local Streamers = {
    {
        Id = 1,
        Platform = "Twitch", -- "Twitch" | "Kick" | "Youtube"
        Passport = 202,
        Name = "Streamer Exemplo",
        Code = "streamerexemplo",
        Points = 2450,
        Online = true,
        Viewers = 387
    },
    {
        Id = 2,
        Platform = "Kick",
        Passport = 101,
        Name = "Jogador Exemplo",
        Code = "jogadorexemplo",
        Points = 1980,
        Online = false,
        Viewers = 0
    }
}

local function FindUser(Passport)
    for _, User in ipairs(Users) do
        if User.Passport == Passport then
            return User
        end
    end
end

local function FindShopItem(Id)
    for _, Item in ipairs(Shop.Items) do
        if Item.Id == Id then
            return Item
        end
    end
end

local function FindStreamerByPassport(Passport)
    for _, Streamer in ipairs(Streamers) do
        if Streamer.Passport == Passport then
            return Streamer
        end
    end
end

local function NextStreamerId()
    local HighestId = 0

    for _, Streamer in ipairs(Streamers) do
        HighestId = math.max(HighestId, Streamer.Id)
    end

    return HighestId + 1
end

-- ============================================================
--  SendNUIMessage (Lua -> NUI)
-- ============================================================

-- Abre a interface.
-- Payload.IsAdmin -> boolean; libera a aba administrativa "Streamers".
local function OpenInterface(IsAdmin)
    SetNuiFocus(true, true)
    SendInterfaceMessage("Open", {
        IsAdmin = IsAdmin == true
    })
end

-- Exibe um toast.
-- Type -> "verde" | "vermelho" | "amarelo".
local function NotifyInterface(Type, Title, Message)
    SendInterfaceMessage("Notify", {
        Type = Type,
        Title = Title,
        Message = Message
    })
end

-- Fecha pelo client e devolve foco ao jogo.
local function CloseInterface()
    SetNuiFocus(false, false)
    SendInterfaceMessage("Close")
end

-- Exemplos de uso pelos demais scripts deste resource:
-- OpenInterface(true)
-- NotifyInterface("verde", "Sucesso", "Operação concluída.")
-- CloseInterface()

-- ============================================================
--  RegisterNUICallback (NUI -> Lua)
-- ============================================================

RegisterNUICallback("Close", function(Data, Callback)
    -- Data -> {}
    SetNuiFocus(false, false)
    Callback(true)
end)

RegisterNUICallback("SearchUser", function(Data, Callback)
    -- Data.Search -> string | number; nome ou passaporte.
    -- Response -> Array<{ Passport: number, Name: string }>.
    local Search = string.lower(tostring(Data.Search or ""))
    local Result = {}

    for _, User in ipairs(Users) do
        local Name = string.lower(User.Name)
        local Passport = tostring(User.Passport)

        if string.find(Name, Search, 1, true) or string.find(Passport, Search, 1, true) then
            Result[#Result + 1] = {
                Passport = User.Passport,
                Name = User.Name
            }
        end
    end

    Callback(Result)
end)

RegisterNUICallback("ShopList", function(Data, Callback)
    -- Data -> {}
    -- Response.Points -> number; saldo atual.
    -- Response.Items[] -> { Id, Name, Description, Price, Remaining? }.
    Callback(Shop)
end)

RegisterNUICallback("ShopBuy", function(Data, Callback)
    -- Data.Id -> number; identificador do item.
    -- Response -> boolean; true faz o frontend recarregar a loja.
    local Id = tonumber(Data.Id)
    local Item = Id and FindShopItem(Id)
    local Available = Item and (Item.Remaining == nil or Item.Remaining > 0)
    local Success = Available and Shop.Points >= Item.Price

    if Success then
        Shop.Points = Shop.Points - Item.Price

        if Item.Remaining ~= nil then
            Item.Remaining = Item.Remaining - 1
        end
    end

    Callback(Success == true)
end)

RegisterNUICallback("Ranking", function(Data, Callback)
    -- Data -> {}
    -- Response -> Array<{ Passport, Name, Minutes, Points }>.
    -- Minutes representa o tempo total de transmissão em minutos.
    Callback(Ranking)
end)

RegisterNUICallback("List", function(Data, Callback)
    -- Data -> {}
    -- Response -> Array<{
    --   Id, Platform, Passport, Name, Code, Points, Online, Viewers
    -- }>.
    Callback(Streamers)
end)

RegisterNUICallback("Add", function(Data, Callback)
    -- Data.Platform -> "Twitch" | "Kick" | "Youtube".
    -- Data.Passport -> number; jogador selecionado.
    -- Data.Code -> string; identificador do canal sem espaços nas pontas.
    -- Response -> boolean; true limpa o formulário e recarrega a lista.
    local Passport = tonumber(Data.Passport)
    local Platform = tostring(Data.Platform or "")
    local Code = tostring(Data.Code or "")
    local User = Passport and FindUser(Passport)
    local IsPlatformValid =
        Platform == "Twitch" or Platform == "Kick" or Platform == "Youtube"
    local Success =
        User ~= nil and
        IsPlatformValid and
        Code ~= "" and
        FindStreamerByPassport(Passport) == nil

    if Success then
        Streamers[#Streamers + 1] = {
            Id = NextStreamerId(),
            Platform = Platform,
            Passport = Passport,
            Name = User.Name,
            Code = Code,
            Points = 0,
            Online = false,
            Viewers = 0
        }
    end

    Callback(Success == true)
end)

RegisterNUICallback("AdjustPoints", function(Data, Callback)
    -- Data.Mode -> "Add" | "Remove".
    -- Data.Passport -> number; passaporte do streamer.
    -- Data.Amount -> number inteiro positivo; quantidade de pontos.
    -- Response -> boolean; true fecha o modal e recarrega a lista.
    local Passport = tonumber(Data.Passport)
    local Amount = tonumber(Data.Amount)
    local Streamer = Passport and FindStreamerByPassport(Passport)
    local IsModeValid = Data.Mode == "Add" or Data.Mode == "Remove"
    local Success =
        Streamer ~= nil and
        IsModeValid and
        Amount ~= nil and
        Amount > 0

    if Success then
        if Data.Mode == "Remove" then
            Streamer.Points = math.max(0, Streamer.Points - Amount)
        else
            Streamer.Points = Streamer.Points + Amount
        end
    end

    Callback(Success == true)
end)

RegisterNUICallback("Remove", function(Data, Callback)
    -- Data.Id -> number; identificador do streamer.
    -- Response -> boolean; true faz o frontend recarregar a lista.
    local Id = tonumber(Data.Id)
    local Success = false

    if Id then
        for Index, Streamer in ipairs(Streamers) do
            if Streamer.Id == Id then
                table.remove(Streamers, Index)
                Success = true
                break
            end
        end
    end

    Callback(Success)
end)

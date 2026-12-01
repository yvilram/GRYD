const retroCatalog = document.getElementById("retro-catalog");
const retroStatus = document.getElementById("retro-status");
const retroPlatformNav = document.getElementById("retro-platform-nav");
const retroSearch = document.getElementById("retro-search");
const retroPlayer = document.getElementById("retro-player");
const retroPlayerTitle = document.getElementById("retro-player-title");
const retroPlayerStatus = document.getElementById("retro-player-status");
const retroPlayerStatusMessage = document.getElementById("retro-player-status-message");
const retroPlayerFrame = document.getElementById("retro-player-frame");
const retroPlayerBack = document.getElementById("retro-player-back");
const retroLocalRom = document.getElementById("retro-local-rom");
const retroLocalRomButton = document.getElementById("retro-local-rom-button");

const applyLocalUploadSetting = enabled => {
    retroLocalRomButton.hidden = !enabled;
    retroLocalRom.disabled = !enabled;

    if (!enabled) {
        retroLocalRom.value = "";
    }
};

const loadRetroSettings = async () => {
    try {
        const response = await fetch(
            `${API_URL}/api/app-settings`
        );

        if (!response.ok) {
            throw new Error(
                "Could not load Retro Games settings."
            );
        }

        const settings = await response.json();

        applyLocalUploadSetting(
            settings.retroLocalUploadEnabled === true
        );
    } catch (error) {
        console.error(
            "Could not load Retro Games settings:",
            error
        );

        applyLocalUploadSetting(false);
    }
};

window.addEventListener(
    "app:settings-changed",
    ({ detail }) => {
        if (
            typeof detail?.retroLocalUploadEnabled !== "boolean"
        ) {
            return;
        }

        applyLocalUploadSetting(
            detail.retroLocalUploadEnabled
        );
    }
);

const ENABLE_LOCAL_GAMES = false;

retroLocalRomButton.hidden = !ENABLE_LOCAL_GAMES;
retroLocalRom.disabled = !ENABLE_LOCAL_GAMES;



let retroGames = [];
let retroPlatforms = [];
let activeRetroPlatform = null;
let retroEmulator = null;
let retroGamesLoaded = false;
let retroGamesLoading = false;
let retroPlayerStartTimeout = 0;
let activeLocalRomUrl = null;

const LOCAL_ROM_FORMATS = {
    n64: {
        core: "n64",
        system: "Nintendo 64",
        systemShort: "N64",
        platformId: "n64"
    },
    z64: {
        core: "n64",
        system: "Nintendo 64",
        systemShort: "N64",
        platformId: "n64"
    },
    v64: {
        core: "n64",
        system: "Nintendo 64",
        systemShort: "N64",
        platformId: "n64"
    },
    sfc: {
        core: "snes",
        system: "Super Nintendo",
        systemShort: "SNES",
        platformId: "snes"
    },
    smc: {
        core: "snes",
        system: "Super Nintendo",
        systemShort: "SNES",
        platformId: "snes"
    },
    md: {
        core: "segaMD",
        system: "Sega Genesis",
        systemShort: "Sega Genesis",
        platformId: "sega-genesis"
    },
    gba: {
        core: "gba",
        system: "Game Boy Advance",
        systemShort: "GBA",
        platformId: "gba"
    },
    chd: {
        core: "psx",
        system: "PlayStation",
        systemShort: "PS1",
        platformId: "ps1"
    }
};

const getPlatformLabel = platform => {
    const normalizedId = platform.id.toLocaleLowerCase();
    if (normalizedId === "n64") return "N64";
    if (normalizedId === "snes") return "SNES";

    return platform.name
        .replace(/[-_]+/g, " ")
        .replace(/\b[a-z]/g, character => character.toLocaleUpperCase());
};

const renderRetroPlatformNav = () => {
    retroPlatformNav.replaceChildren();
    retroPlatformNav.hidden = retroPlatforms.length === 0;

    const platforms = [
        { id: null, name: "All systems" },
        ...retroPlatforms
    ];

    for (const platform of platforms) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "retro-platform-nav__button";
        button.setAttribute("aria-pressed", String(platform.id === activeRetroPlatform));
        if (platform.id === null) {
            button.dataset.allPlatforms = "";
        } else {
            button.dataset.platformId = platform.id;
        }

        const icon = document.createElement("i");
        icon.className = "bi bi-controller";
        icon.setAttribute("aria-hidden", "true");

        const label = document.createElement("span");
        label.textContent = platform.id === null ? platform.name : getPlatformLabel(platform);

        button.append(icon, label);
        retroPlatformNav.append(button);
    }
};

let retroSkeletonTimer = 0;

const clearRetroSkeletons = () => {
    window.clearTimeout(retroSkeletonTimer);
    retroSkeletonTimer = 0;
    retroCatalog.removeAttribute("aria-busy");
    retroCatalog.querySelectorAll(".retro-card--loading").forEach(card => card.remove());
};

const showRetroSkeletons = () => {
    retroCatalog.setAttribute("aria-busy", "true");
    retroSkeletonTimer = window.setTimeout(() => {
        if (!retroGamesLoading || retroCatalog.childElementCount) return;

        const skeletons = document.createDocumentFragment();
        for (let index = 0; index < 6; index += 1) {
            const card = document.createElement("article");
            card.className = "retro-card retro-card--loading";
            card.setAttribute("aria-hidden", "true");
            const artwork = document.createElement("div");
            artwork.className = "retro-card__artwork retro-card__artwork--loading";
            const body = document.createElement("div");
            body.className = "retro-card__body";
            const title = document.createElement("span");
            title.className = "retro-card__loading-line";
            const footer = document.createElement("span");
            footer.className = "retro-card__loading-line retro-card__loading-line--short";
            body.append(title, footer);
            card.append(artwork, body);
            skeletons.appendChild(card);
        }
        retroCatalog.appendChild(skeletons);
    }, 140);
};

const renderRetroGames = () => {
    clearRetroSkeletons();
    retroStatus.removeAttribute("data-loading");
    const query = retroSearch.value.trim().toLocaleLowerCase();
    const filteredGames = retroGames
        .map((game, index) => ({ game, index }))
        .filter(({ game }) => (
            (activeRetroPlatform === null || game.platformId === activeRetroPlatform) &&
            game.title.toLocaleLowerCase().includes(query)
        ));

    retroCatalog.replaceChildren();
    const retroFilterCount = document.getElementById("retro-filter-count");
    if (retroFilterCount) retroFilterCount.textContent = String(filteredGames.length);
    for (const { game, index } of filteredGames) {
        const card = document.createElement("article");
        card.className = "retro-card";

        const artwork = document.createElement("div");
        artwork.className = "retro-card__artwork";
        artwork.setAttribute("aria-hidden", "true");

        const fallback = document.createElement("div");
        fallback.className = "retro-card__fallback";
        const fallbackIcon = document.createElement("i");
        fallbackIcon.className = "bi bi-controller";
        fallbackIcon.setAttribute("aria-hidden", "true");
        const fallbackLabel = document.createElement("span");
        fallbackLabel.textContent = game.systemShort;
        fallback.append(fallbackIcon, fallbackLabel);
        artwork.append(fallback);

        if (game.coverUrl) {
            const cover = document.createElement("img");
            cover.className = "retro-card__cover";
            cover.src = game.coverUrl;
            cover.alt = "";
            cover.loading = "lazy";
            cover.addEventListener("error", () => {
                artwork.dataset.coverMissing = "true";
                cover.remove();
            }, { once: true });
            artwork.append(cover);
        } else {
            artwork.dataset.coverMissing = "true";
        }

        const body = document.createElement("div");
        body.className = "retro-card__body";

        const title = document.createElement("h2");
        title.className = "retro-card__title";
        title.textContent = game.title;

        const platform = document.createElement("span");
        platform.className = "retro-card__platform";
        platform.setAttribute("aria-label", `Platform: ${game.system}`);
        platform.title = game.system;

        const platformIcon = document.createElement("i");
        platformIcon.className = "bi bi-controller";
        platformIcon.setAttribute("aria-hidden", "true");
        const platformLabel = document.createElement("span");
        platformLabel.textContent = game.systemShort;
        platform.append(platformIcon, platformLabel);

        const playButton = document.createElement("button");
        playButton.type = "button";
        playButton.className = "retro-card__play";
        playButton.dataset.retroGameIndex = String(index);
        const playIcon = document.createElement("i");
        playIcon.className = "bi bi-play-fill";
        playIcon.setAttribute("aria-hidden", "true");
        const playLabel = document.createElement("span");
        playLabel.textContent = "Play";
        playButton.setAttribute("aria-label", `Play ${game.title}`);
        playButton.append(playLabel, playIcon);

        const footer = document.createElement("div");
        footer.className = "retro-card__footer";
        footer.append(platform, playButton);

        body.append(title, footer);
        card.append(artwork, body);
        retroCatalog.append(card);
    }

    if (retroGamesLoaded) {
        retroStatus.textContent = filteredGames.length
            ? `${filteredGames.length} ${filteredGames.length === 1 ? "game" : "games"}`
            : query
                ? "No games match your search."
                : "No retro games are available yet.";
    }
};

const escapeInlineJson = value => JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

const createPlayerDocument = (game, emulator) => `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
        html, body, #game { width: 100%; height: 100%; margin: 0; }
        body { background: #000; }
    </style>
</head>
<body>
    <div id="game"></div>
    <script>
        window.EJS_player = "#game";
        window.EJS_core = ${escapeInlineJson(game.core)};
        window.EJS_gameUrl = ${escapeInlineJson(game.url)};
        window.EJS_pathtodata = ${escapeInlineJson(emulator.dataPath)};
        window.EJS_language = "en-US";
        window.EJS_disableAutoLang = false;
        window.EJS_startOnLoaded = true;
        window.EJS_onGameStart = () => {
            window.parent.postMessage({ type: "gryd-retro-started" }, "*");
        };
        const emulatorLoader = document.createElement("script");
        emulatorLoader.src = ${escapeInlineJson(emulator.loaderUrl)};
        emulatorLoader.addEventListener("error", () => {
            window.parent.postMessage({ type: "gryd-retro-loader-error" }, "*");
        });
        document.body.append(emulatorLoader);
    </script>
</body>
</html>`;

const openLocalRetroGame = file => {
    if (!file) return;

    if (!retroEmulator) {
        window.showAppNotice(
            "The emulator is still loading. Please try again.",
            "error"
        );
        return;
    }

    const extension = file.name
        .split(".")
        .pop()
        ?.toLocaleLowerCase();

    const format = LOCAL_ROM_FORMATS[extension];

    if (!format) {
        window.showAppNotice(
            `Unsupported game format: .${extension || "unknown"}`,
            "error"
        );
        return;
    }

    if (activeLocalRomUrl) {
        URL.revokeObjectURL(activeLocalRomUrl);
    }

    activeLocalRomUrl = URL.createObjectURL(file);

    const game = {
        title: file.name
            .replace(/\.[^.]+$/, "")
            .replace(/_/g, " "),
        path: null,
        url: activeLocalRomUrl,
        coverUrl: null,
        source: "local",
        ...format
    };

    startRetroGame(game);
};

const stopRetroGame = () => {
    window.clearTimeout(retroPlayerStartTimeout);
    retroPlayerFrame.srcdoc = "";

    if (activeLocalRomUrl) {
        URL.revokeObjectURL(activeLocalRomUrl);
        activeLocalRomUrl = null;
    }

    retroPlayer.hidden = true;
    const retroLayout = retroPlayer.closest(".retro-view")?.querySelector(".retro-layout");
    if (retroLayout) retroLayout.hidden = false;
    retroCatalog.hidden = false;
    retroStatus.hidden = false;
    retroPlayerStatus.hidden = true;
    delete retroPlayerStatus.dataset.state;
};

const startRetroGame = game => {
    if (!retroEmulator) return;

    retroPlayerTitle.textContent = game.title;
    retroPlayerFrame.title = `${game.title} ${game.system} game player`;
    retroPlayerStatusMessage.textContent = "Starting EmulatorJS…";
    retroPlayerStatus.dataset.state = "loading";
    retroPlayerStatus.hidden = false;
    retroCatalog.hidden = true;
    retroStatus.hidden = true;
    retroPlayer.hidden = false;
    const retroLayout = retroPlayer.closest(".retro-view")?.querySelector(".retro-layout");
    if (retroLayout) retroLayout.hidden = true;
    retroPlayerFrame.srcdoc = createPlayerDocument(game, retroEmulator);
    retroPlayerStartTimeout = window.setTimeout(() => {
        retroPlayerStatus.dataset.state = "error";
        retroPlayerStatusMessage.textContent =
            "The emulator did not start. Check that the complete EmulatorJS data package " +
            "is public under emulatorjs/data and that the ROM URL is accessible.";
    }, 120000);
};

const loadRetroGames = async () => {
    if (retroGamesLoaded || retroGamesLoading) return;
    retroGamesLoading = true;
    showRetroSkeletons();
    retroStatus.hidden = false;
    retroStatus.dataset.loading = "true";
    retroStatus.textContent = "Loading games…";

    try {
        const response = await fetch(`${API_URL}/api/retro-games`, {
            credentials: "include"
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Could not load retro games.");
        }
        if (!Array.isArray(result.games) ||
            !Array.isArray(result.platforms) ||
            !result.emulator ||
            typeof result.emulator.loaderUrl !== "string" ||
            typeof result.emulator.dataPath !== "string") {
            throw new Error("The retro games response was invalid.");
        }

        retroGames = result.games;
        retroPlatforms = result.platforms;
        retroEmulator = result.emulator;
        retroGamesLoaded = true;
        renderRetroPlatformNav();
        renderRetroGames();
    } catch (error) {
        console.error("Could not load retro games:", error);
        clearRetroSkeletons();
        retroStatus.removeAttribute("data-loading");
        retroStatus.textContent = "Could not load the retro games catalog. Please try again.";
        window.showAppNotice("Could not load the retro games catalog.", "error");
    } finally {
        retroGamesLoading = false;
    }
};

retroSearch.addEventListener("input", renderRetroGames);
retroLocalRomButton.addEventListener("click", () => retroLocalRom.click());
retroPlatformNav.addEventListener("click", event => {
    const button = event.target instanceof Element
        ? event.target.closest("button")
        : null;
    if (!button) return;

    activeRetroPlatform = button.hasAttribute("data-all-platforms")
        ? null
        : button.dataset.platformId;
    renderRetroPlatformNav();
    renderRetroGames();
});
retroPlayerBack.addEventListener("click", stopRetroGame);
retroCatalog.addEventListener("click", event => {
    const button = event.target instanceof Element
        ? event.target.closest("[data-retro-game-index]")
        : null;
    if (!button) return;

    const game = retroGames[Number(button.dataset.retroGameIndex)];
    if (game) startRetroGame(game);
});

window.addEventListener("message", event => {
    if (event.source !== retroPlayerFrame.contentWindow) return;

    if (event.data?.type === "gryd-retro-started") {
        window.clearTimeout(retroPlayerStartTimeout);
        retroPlayerStatus.hidden = true;
    } else if (event.data?.type === "gryd-retro-loader-error") {
        window.clearTimeout(retroPlayerStartTimeout);
        retroPlayerStatus.dataset.state = "error";
        retroPlayerStatusMessage.textContent =
            "Could not load EmulatorJS. Check that emulatorjs/data/loader.js is public.";
    }
});

document.addEventListener("app:navigate", ({ detail }) => {
    if (detail.route !== "retro") {
        stopRetroGame();
        return;
    }

    loadRetroSettings();
    loadRetroGames();
});

retroLocalRom.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (file) {
        openLocalRetroGame(file);
    }

    event.target.value = "";
});

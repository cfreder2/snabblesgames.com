/*
 * The desktop build (desktop/): what its window offers the game, or null in a browser.
 *
 *   quit()                 close the game
 *   toggleFullscreen()     and isFullscreen()
 *
 * A browser has a reload button and a tab to close, so the web game has no way to quit or
 * to go back to the title. A window filling the screen, with a pad in your hands, needs
 * both: with this present the pause screen is a menu (draw.js pauseMenu, main.js menuDo).
 */
export const desktop = (typeof window !== 'undefined' && window.mantisDesktop) || null;

/**
 * base.scraper.js
 * ---------------
 * Clase base para scrapers construidos con Playwright.
 *
 * Proporciona:
 *  - Ciclo de vida del navegador (start / close)
 *  - Retry automático con backoff lineal
 *  - Bloqueo de recursos innecesarios (imágenes, fuentes)
 *  - Métodos utilitarios para navegación, interacción y extracción
 *  - Hooks extensibles (`onAfterStart`, `onBeforeClose`)
 *
 * @example
 * import { BaseScraper } from '../core/index.js'
 *
 * class MiScraper extends BaseScraper {
 *   constructor() {
 *     super({ headless: true, debug: true })
 *   }
 *   async onAfterStart() {
 *     await this.goto('https://example.com')
 *   }
 * }
 */
import { chromium } from 'playwright'
import { ScraperLogger, LogLevel } from '../utils/logger.js'
import {
  BrowserNotInitializedError,
  NavigationError,
  SelectorNotFoundError,
  RetryLimitError,
} from '../errors/index.js'

export class BaseScraper {

  /**
   * @param {Object}   [config]
   * @param {boolean}  [config.headless=true]
   * @param {number}   [config.defaultTimeout=15000]
   * @param {boolean}  [config.blockResources=true]
   * @param {boolean}  [config.debug=false]
   * @param {number}   [config.retryAttempts=3]
   * @param {string[]} [config.browserArgs]
   */
  constructor(config = {}) {
    this.config = {
      headless: true,
      defaultTimeout: 15000,
      blockResources: true,
      debug: false,
      retryAttempts: 3,
      browserArgs: ['--disable-gpu', '--no-sandbox'],
      ...config,
    }

    this.browser = null
    this.page    = null
    this.context = null

    const logLevel  = this.config.debug ? LogLevel.DEBUG : LogLevel.INFO
    this.logger = new ScraperLogger(this.constructor.name, logLevel)
  }

  // ── Ciclo de vida ───────────────────────────────────────────────

  async start() {
    try {
      this.logger.info('Iniciando navegador...')

      this.browser = await chromium.launch({
        headless: this.config.headless,
        args: this.config.browserArgs,
      })

      this.context = await this.browser.newContext({
        viewport:  { width: 1280, height: 720 },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ETL-Academico/1.0',
      })

      this.page = await this.context.newPage()
      this.page.setDefaultTimeout(this.config.defaultTimeout)

      if (this.config.blockResources) {
        await this._blockUnnecessaryResources()
      }

      await this.onAfterStart()
      this.logger.success('Navegador iniciado correctamente')
    } catch (error) {
      this.logger.error('Error al iniciar el navegador', error)
      throw error
    }
  }

  async close() {
    try {
      await this.onBeforeClose()
      this.logger.info('Cerrando navegador...')

      if (this.page)    await this.page.close()
      if (this.context) await this.context.close()
      if (this.browser) await this.browser.close()

      this.logger.success('Navegador cerrado correctamente')
    } catch (error) {
      this.logger.error('Error al cerrar el navegador', error)
    }
  }

  // ── Navegación ──────────────────────────────────────────────────

  async goto(url, options = {}) {
    this._ensureBrowserInitialized()

    return this._retry(async () => {
      this.logger.debug(`Navegando a: ${url}`)
      await this.page.goto(url, { waitUntil: 'domcontentloaded', ...options })
    }, `goto ${url}`, NavigationError)
  }

  async waitForSelector(selector, options = {}) {
    this._ensureBrowserInitialized()

    return this._retry(async () => {
      this.logger.debug(`Esperando selector: ${selector}`)
      return await this.page.waitForSelector(selector, { state: 'attached', ...options })
    }, `waitForSelector ${selector}`, SelectorNotFoundError)
  }

  async waitForCondition(predicate, args = {}, options = {}) {
    return this._retry(async () => {
      this.logger.debug('Esperando condición personalizada...')
      return await this.page.waitForFunction(predicate, args, {
        timeout: this.config.defaultTimeout,
        ...options,
      })
    }, 'waitForCondition')
  }

  // ── Interacción ─────────────────────────────────────────────────

  async click(selector, options = {}) {
    return this._retry(async () => {
      this.logger.debug(`Haciendo clic en: ${selector}`)
      await this.page.click(selector, options)
    }, `click ${selector}`)
  }

  async type(selector, text, options = {}) {
    return this._retry(async () => {
      this.logger.debug(`Escribiendo en ${selector}: ${text}`)
      await this.page.type(selector, text, options)
    }, `type ${selector}`)
  }

  async selectOption(selector, value, waitAfter = 50) {
    return this._retry(async () => {
      this.logger.debug(`Seleccionando opción ${value} en ${selector}`)
      await this.page.selectOption(selector, value)
      if (waitAfter > 0) await this.wait(waitAfter)
    }, `selectOption ${selector} = ${value}`)
  }

  // ── Extracción de datos ─────────────────────────────────────────

  async getSelectOptions(selector, skip = ['0', '', ' ']) {
    return this._retry(async () => {
      this.logger.debug(`Obteniendo opciones de: ${selector}`)

      return await this.page.$$eval(
        `${selector} option`,
        (opts, skipValues) =>
          opts
            .filter((o) => !skipValues.includes(o.value.trim()))
            .map((o) => ({ value: o.value.trim(), nombre: o.textContent.trim() })),
        skip,
      )
    }, `getSelectOptions ${selector}`)
  }

  async getText(selector) {
    return this._retry(async () =>
      await this.page.$eval(selector, (el) => el.textContent.trim()),
    `getText ${selector}`)
  }

  async getAttribute(selector, attribute) {
    return this._retry(async () =>
      await this.page.$eval(
        selector,
        (el, attr) => el.getAttribute(attr),
        attribute,
      ),
    `getAttribute ${selector}[${attribute}]`)
  }

  async exists(selector) {
    try {
      const element = await this.page.$(selector)
      return element !== null
    } catch {
      return false
    }
  }

  async evaluate(fn, ...args) {
    return this._retry(async () =>
      await this.page.evaluate(fn, ...args),
    'evaluate')
  }

  // ── Utilidades ──────────────────────────────────────────────────

  async wait(ms) {
    this.logger.debug(`Esperando ${ms}ms...`)
    await this.page.waitForTimeout(ms)
  }

  async screenshot(path, options = {}) {
    try {
      this.logger.debug(`Tomando screenshot: ${path}`)
      await this.page.screenshot({ path, ...options })
    } catch (error) {
      this.logger.error('Error al tomar screenshot', error)
    }
  }

  // ── Hooks (override en subclases) ───────────────────────────────

  /** Se ejecuta después de iniciar el navegador */
  async onAfterStart() { /* override en subclase */ }

  /** Se ejecuta antes de cerrar el navegador */
  async onBeforeClose() { /* override en subclase */ }

  // ── Protegidos ──────────────────────────────────────────────────

  /** @protected */
  log(message) {
    this.logger.debug(message)
  }

  /** @protected */
  logError(message, error) {
    this.logger.error(message, error)
  }

  // ── Privados ────────────────────────────────────────────────────

  async _blockUnnecessaryResources() {
    await this.page.route('**/*.{png,jpg,jpeg,gif,svg,ico,woff,woff2,ttf,eot}', (route) => {
      route.abort()
    })
    this.logger.debug('Recursos bloqueados: imágenes y fuentes')
  }

  async _retry(operation, operationName = 'operation', ErrorClass = null) {
    let lastError

    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        return await operation()
      } catch (error) {
        lastError = error

        if (attempt < this.config.retryAttempts) {
          const delay = attempt * 1000
          this.logger.debug(
            `Reintento ${attempt}/${this.config.retryAttempts} para "${operationName}" en ${delay}ms`,
          )
          await new Promise((r) => setTimeout(r, delay))
        }
      }
    }

    this.logger.error(
      `Falló después de ${this.config.retryAttempts} intentos: ${operationName}`,
      lastError,
    )

    if (ErrorClass) {
      throw new RetryLimitError(operationName, this.config.retryAttempts, lastError)
    }
    throw lastError
  }

  _ensureBrowserInitialized() {
    if (!this.browser || !this.page) {
      throw new BrowserNotInitializedError()
    }
  }
}

/**
 * errors/index.js
 * Errores personalizados del sistema ETL para scraping
 */

export class BrowserNotInitializedError extends Error {
  constructor() {
    super('El navegador no está inicializado. Llama a start() antes de usarlo.')
    this.name = 'BrowserNotInitializedError'
  }
}

export class NavigationError extends Error {
  constructor(url, cause) {
    super(`Error al navegar a: ${url}`)
    this.name = 'NavigationError'
    this.cause = cause
  }
}

export class SelectorNotFoundError extends Error {
  constructor(selector, cause) {
    super(`Selector no encontrado: ${selector}`)
    this.name = 'SelectorNotFoundError'
    this.cause = cause
  }
}

export class RetryLimitError extends Error {
  constructor(operationName, attempts, cause) {
    super(`Límite de reintentos (${attempts}) alcanzado para: ${operationName}`)
    this.name = 'RetryLimitError'
    this.cause = cause
  }
}

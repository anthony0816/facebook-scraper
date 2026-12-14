import {DBManager} from '../db/db_manager.mjs'
export class ExecutionManager {

  /**
   * Crea y ejecuta una nueva ejecución de publicación.
   *
   * @param {Object}      args                  Objeto con todos los parámetros de la ejecución.
   * @param {string}      args.browserName      Nombre del navegador a lanzar (ej: "chromium", "firefox").
   * @param {Object}      args.driver           Driver de automatización (Playwright/Puppeteer).
   * @param {Array<Object>} args.collectedGroups Grupos recolectados (todos).
   * @param {Array<Object>} args.pendingGroups   Grupos pendientes de publicar.
   * @param {Object}      args.flags            Flags de CLI (ej: { 'batch-limit': '3', randomize: true }).
   * @param {Object}      args.params           Parámetros de configuración (BATCH_SIZE, REST_BETWEEN_BATCHES, etc.).
   * @param {Array<Object>} args.publishedGroups Grupos ya publicados en esta corrida.
   * @param {Object}      args.state            Estado de error o de exito success error
   * @param {String}      args.execMode         Modo do de ejecucion multi o single 
   * @param {String | null} args.error     Error de la ejecucion de haber alguno
   *
   * @returns {Promise<number>} Código/estado de la ejecución.
   */
  static async createExecution(args){
    const {
      browserName,
      driver,
      collectedGroups,
      pendingGroups,
      flags,
      params,
      publishedGroups,
      state,
      execMode,
      error
    } = args;
    console.log({args})
    const res = await DBManager.create('execution', args)
    
  }
}
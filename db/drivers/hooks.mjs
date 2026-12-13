import {DB_DRIVER_TYPE} from '../../consts/db.mjs'
import {JsonDBDriver} from './json_db_driver.mjs'
import {SQliteDBDriver} from './sqlite_db_driver.mjs'

export function useDriver(){
    switch (DB_DRIVER_TYPE){
        case 'JSON':
            return JsonDBDriver
        case 'SQLITE':
            return SQliteDBDriver
        default:
            throw new Error(`The driver type specified either does not exist or is not supported yet. Driver: ${DB_DRIVER_TYPE}`)
    }
}
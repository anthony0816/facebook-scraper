import {useDriver} from './drivers/hooks.mjs'

class DBManager{
    driver

    constructor(driver){
        this.driver = driver
    }

     create(model){}
     delete(model, id){}
     update(model, id, fields){}
     patch(model, id, fields){}

}

export const DBManager = DBManager(useDriver())


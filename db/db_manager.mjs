import { useDriver } from './drivers/hooks.mjs';

class DatabaseManager {
    driver;

    constructor(driver) {
        this.driver = driver;
    }

    async create(model, fields) {
        return await this.driver.create(model, fields);
    }
    delete(model, id) {}
    update(model, id, fields) {}
    patch(model, id, fields) {}
}

export const DBManager = new DatabaseManager(useDriver());


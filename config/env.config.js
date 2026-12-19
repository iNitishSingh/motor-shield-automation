require('dotenv').config();


const ENVIRONMENTS={
    "local": {
        baseURL: 'http://localhost:3000',
        username: process.env.APP_USERNAME,
        password: process.env.APP_PASSWORD
    },
    "qa":{
        baseURL: 'http://qa.example.com',
        username: process.env.APP_USERNAME,
        password: process.env.APP_PASSWORD

    }
}
const TEST_ENV = process.env.TEST_ENV || 'local'
 if(!ENVIRONMENTS[TEST_ENV]){
   throw new Error(`Invalid TEST_ENV "${TEST_ENV}". Use one of: ${Object.keys(ENVIRONMENTS).join(', ')}`);
 };

 module.exports = ENVIRONMENTS[TEST_ENV];

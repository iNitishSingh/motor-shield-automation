const {test,expect}=require('@playwright/test');

test('health check return up',{tag:['@smoke','@regression']},async({request})=>{

    const response=await request.get('/api/health');
    expect(response.status()).toBe(200);
    const responseBody=await response.json();
    expect(responseBody.status).toBe('UP');
})
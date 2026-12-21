import { expect, test } from "@playwright/test";

test("Bluetooth consent and internal storage work without a card", async ({page})=>{
  await page.addInitScript(()=>{
    const channels=new Map<string,Channel>();
    class Channel extends EventTarget {
      value = new DataView(new ArrayBuffer(0));
      constructor(public id:string){super()}
      async startNotifications(){return this}
      notify(payload:Uint8Array){
        this.value=new DataView(Uint8Array.from(payload).buffer);
        this.dispatchEvent(new Event('characteristicvaluechanged'));
      }
      async writeValueWithResponse(payload:Uint8Array){
        const send=(suffix:string, b:Uint8Array)=>{
          for(const [id,channel] of channels) if(id.endsWith(suffix))channel.notify(b);
        };
        if(payload[0]===0x41)send('def2',Uint8Array.of(0xa1));
        if(payload[0]===0x10)send('f002',new TextEncoder().encode(JSON.stringify({files:[{name:'/01_fatima.bin',size:329732}]})));
      }
      async readValue(){
        return new DataView(new TextEncoder().encode(JSON.stringify({cmd:'device.status.get',ok:true,sd:0})).buffer);
      }
    }
    const service={async getCharacteristic(id:string){
      const ch=new Channel(id);channels.set(id,ch);return ch;
    }};
    const gatt={async connect(){},disconnect(){},async getPrimaryService(){return service}};
    Object.defineProperty(navigator,'bluetooth',{value:{
      async requestDevice(){return Object.assign(new EventTarget(),{gatt})}
    }});
  });
  await page.goto('/?lang=de');
  await page.locator('#splashBluetooth').click();
  await expect(page.locator('.radioFiles')).toContainText('01_fatima.bin');
  await page.goto('/?lang=de&transport=usb');
  await expect(page.locator('#splashBluetooth')).toHaveCount(0);
});

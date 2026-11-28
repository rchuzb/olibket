import { describe,expect,it } from 'vitest';
import { previewHouseholdCsv } from '@/lib/household-import';
const streets=[{id:'A',name:'Namuna A ko‘chasi'}];
const head='street_name,house_number,resident_count,latitude,longitude,active\n';
describe('household CSV import',()=>{
 it('accepts quoted values without requiring coordinates',()=>{const p=previewHouseholdCsv(head+'"Namuna A ko‘chasi","11, A",3,,,true',streets,[]);expect(p.errors).toHaveLength(0);expect(p.rows[0]?.house_number).toBe('11, A');expect(p.rows[0]?.latitude).toBeNull();});
 it('rejects duplicate houses already present',()=>expect(previewHouseholdCsv(head+'Namuna A ko‘chasi,7,3,,,true',streets,[{street_id:'A',house_number:'7'}]).errors).toHaveLength(1));
 it('rejects duplicate houses in one upload',()=>expect(previewHouseholdCsv(head+'Namuna A ko‘chasi,11,3,,,true\nNamuna A ko‘chasi,11,4,,,true',streets,[]).errors).toHaveLength(1));
 it('rejects roles or account columns',()=>expect(previewHouseholdCsv(head.trim()+',role\nNamuna A ko‘chasi,11,3,,,true,dispatcher',streets,[]).errors.length).toBeGreaterThan(0));
 it('rejects unknown streets and invalid coordinates',()=>expect(previewHouseholdCsv(head+'Unknown,11,3,91,181,true',streets,[]).errors).toHaveLength(3));
});
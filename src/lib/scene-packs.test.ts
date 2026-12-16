import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { makeBoseongDraft, isGardenScene, withBoseongScenes } from "./scene-packs";
import { layoutReady, zonePhoto } from "./school-layout";
import { parseClassCreation } from "./school-class-validation";
import { fits } from "./florist";
import { polygon } from "./school-draft";

describe("Boseong garden scenes", () => {
  it("provides six independent, broad planting beds without classroom data", () => {
    const {campus,zones} = makeBoseongDraft()!;
    expect(layoutReady(campus.layout!,zones)).toBe(true);
    expect(JSON.stringify(campus)).not.toContain("data:image");
    expect(campus.layout?.mapPhoto).toBeUndefined();
    expect(parseClassCreation({campus,zones,className:"정원 설계"}).zones).toEqual(zones);
    const images = zones.map((z,index) => {
      const image = zonePhoto(campus,index)!;
      expect(isGardenScene(image)).toBe(true);
      expect(existsSync(join(process.cwd(),"public",image))).toBe(true);
      const pts = polygon(z);
      const twiceArea = pts.reduce((sum,p,i) => {
        const q = pts[(i+1)%pts.length];
        return sum + p.x*q.y - p.y*q.x;
      },0);
      expect(Math.abs(twiceArea)/2).toBeGreaterThan(.33);
      expect(fits(z,{x:.5,y:.5,size:.12})).toBe(true);
      return image;
    });
    expect(new Set(images).size).toBe(6);
  });

  it("does not replace another school, new teacher images or an edited scene", () => {
    const draft = makeBoseongDraft()!;
    expect(makeBoseongDraft({...draft.school,schoolCode:"1234567"})).toBeUndefined();
    expect(makeBoseongDraft(draft.school,["a","b","c","d"])).toBeUndefined();
    draft.zones[0].name = "수정한 장소";
    expect(withBoseongScenes(draft)).toBe(draft);
    expect(draft.zones[0].name).toBe("수정한 장소");
  });

  it("rejects arbitrary paths, other campus ids and duplicate scenes", () => {
    const {campus,zones} = makeBoseongDraft()!;
    const request = {campus,zones,className:"설계"};
    const views = campus.layout!.views;
    const scene = views[0].image;
    for(const invalid of [scene+"?q=1", scene+"/../b.webp","/etc/passwd","https://example.org/a.webp",views[1].image]){
      views[0].image = invalid;
      expect(()=>parseClassCreation(request)).toThrow();
    }
    views[0].image = scene;
    campus.id = "school-1234567";
    expect(()=>parseClassCreation(request)).toThrow();
  });
});

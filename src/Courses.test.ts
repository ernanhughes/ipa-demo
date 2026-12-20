import { describe, expect, it } from "vitest";
import { relatedCourse } from "./Courses";
import { courses } from "./courses.json";

describe("IPA course catalogue", () => {
  it("uses unique IPA course paths", () => {
    expect(new Set(courses.map(c => c.slug)).size).toBe(courses.length);
    for (const course of courses) expect(course.slug).toMatch(/^[a-z0-9-]+$/);
  });
  it("prioritises specific titles over broader subjects", () => {
    expect(relatedCourse("Guidelines for the Responsible Use of AI", ["Digital"])?.slug).toBe("implementing-the-ai-guidelines");
    expect(relatedCourse("Procurement guidelines", [])?.slug).toBe("certificate-in-public-procurement");
  });
  it("uses subjects when relevant and avoids unrelated suggestions", () => {
    expect(relatedCourse("Annual review", ["Open data"])?.slug).toBe("open-data-introduction");
    expect(relatedCourse("Railways", [])).toBeUndefined();
  });
});

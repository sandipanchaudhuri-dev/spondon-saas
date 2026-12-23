import {publicContent} from "../../lib/cms-content";
export const magazineIssues = [
  {
    slug: "issue-1",
    number: "Issue I",
    title: "Debut Shoot",
    description: "The debut fashion editorial of INCLUSÉA, featuring an exclusive wardrobe by Santanu Guha Thakurta — Kolkatanama.",
    wardrobe: "Santanu Guha Thakurta — Kolkatanama",
    models: ["Aditi Sarkar", "Aheli Nath", "Simran Chatterjee"],
    makeup: "Rashida Sultana",
    pages: [
      { src: "/brand/inclusea/issue-1/page-01.jpg", alt: "INCLUSÉA Issue I cover, Debut Shoot — full-length group portrait on a tree-lined path" },
      { src: "/brand/inclusea/issue-1/page-02.jpg", alt: "INCLUSÉA Issue I, page 2 — a second full-length group portrait in the garden" },
      { src: "/brand/inclusea/issue-1/page-03.jpg", alt: "INCLUSÉA Issue I, page 3 — a closer group portrait against green foliage" },
    ],
  },
];

export async function loadMagazineIssues(){const items=await publicContent("magazine");return items===null?magazineIssues:items.map(c=>({slug:c.slug,number:c.issue_number,title:c.title,description:c.description,wardrobe:c.wardrobe,models:c.models.split(",").map(x=>x.trim()).filter(Boolean),makeup:c.makeup,pages:c.media,credits:c.credits}));}

export function EditorialCredits({ issue }: { issue: typeof magazineIssues[number] & {credits?:string} }) {
  return <dl className="inclusea-credits">
    {issue.wardrobe&&<div><dt>Exclusive wardrobe</dt><dd>{issue.wardrobe}</dd></div>}
    {issue.models.length>0&&<div><dt>Models</dt><dd>{issue.models.join(" · ")}</dd></div>}
    {issue.makeup&&<div><dt>Makeup</dt><dd>{issue.makeup}</dd></div>}{issue.credits&&<div><dt>Credits</dt><dd>{issue.credits}</dd></div>}
  </dl>;
}

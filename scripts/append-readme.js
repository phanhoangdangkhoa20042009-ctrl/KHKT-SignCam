const fs = require("fs");
const readmePath = "C:/Users/ADMIN/Downloads/KHKT-SignCam/README.md";
const additionPath = "C:/Users/ADMIN/Downloads/KHKT-SignCam/docs/addition-readme.md";

const content = fs.readFileSync(readmePath, "utf8");
const addition = fs.readFileSync(additionPath, "utf8");

const newContent = content + addition;
fs.writeFileSync(readmePath, newContent, "utf8");
console.log("README.md updated successfully");
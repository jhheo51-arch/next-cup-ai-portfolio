"use strict";

// 가상 쌀 메뉴 출시일을 0일로 둡니다. 숫자는 메뉴 상세를 다시 연 경과일,
// 응답은 7일째 동일한 질문에 대한 답입니다. null은 미응답입니다.
const examples = [
  ["수신", [0, 2], true], ["미수신", [], false],
  ["미수신", [2], true], ["수신", [1], false],
  ["수신", [4], true], ["미수신", [4, 5], false],
  ["미수신", [], null], ["수신", [], true],
  ["미수신", [6], true], ["수신", [3, 5], null],
  ["수신", [], false], ["미수신", [], false],
  ["수신", [6], true], ["미수신", [], true],
  ["미수신", [], null], ["수신", [2], true],
  ["미수신", [7], false], ["수신", [7], true],
  ["수신", [5], false], ["미수신", [], false],
  ["미수신", [], true], ["수신", [], null],
  ["수신", [], true], ["미수신", [], false]
];

function notificationComparison() {
  const customers = examples.map(([group, days, intent], index) => ({
    id: 'CUP-' + String(index + 1).padStart(2, '0'), group, days, intent
  }));
  const groups = ["수신", "미수신"].map(group => {
    const members = customers.filter(person => person.group === group);
    return {
      group, total: members.length,
      revisits: members.filter(person => person.days.some(day => day >= 0 && day < 7)).length,
      respondents: members.filter(person => person.intent !== null).length,
      positive: members.filter(person => person.intent === true).length
    };
  });
  return {customers, groups};
}

module.exports = {notificationComparison};

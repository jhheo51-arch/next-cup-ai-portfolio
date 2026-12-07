const test = require('node:test');
const assert = require('node:assert/strict');
const {notificationComparison} = require('../app/notification-comparison.cjs');

test('가상 알림 비교에서 반복 조회는 한 명, 7일째 조회와 설문 미응답은 각 지표에서 제외한다', () => {
  const {customers, groups} = notificationComparison();
  assert.equal(new Set(customers.map(person => person.id)).size, 24);
  assert.deepEqual(groups, [
    {group:'수신', total:12, revisits:7, respondents:10, positive:7},
    {group:'미수신', total:12, revisits:3, respondents:10, positive:4}
  ]);
});

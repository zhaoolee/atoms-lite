export default function checkTarget() {
  const target = process.env.ATOMS_TEST_URL;
  if (!target) {
    throw new Error('未配置 ATOMS_TEST_URL。请指定独立测试环境，或用 npm run test:list 查看用例。');
  }
  const url = new URL(target);
  if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' ||
      url.username || url.password || url.search || url.hash) {
    throw new Error('ATOMS_TEST_URL 应为测试站点的 HTTP(S) 根地址，不带凭证、查询参数或片段。');
  }
}

#!/usr/bin/env bash
# 安装 MinerU（独立 conda 环境，避免污染项目 env；MinerU 依赖 PyTorch 较重）
set -e

echo "==> 创建 conda 环境 mineru（Python 3.11）"
conda create -n mineru python=3.11 -y

echo "==> 激活并安装 mineru[cli]"
source "$(conda info --base)/etc/profile.d/conda.sh"
conda activate mineru
pip install -U "mineru[cli]"

echo "==> 验证 CLI"
mineru --help >/dev/null 2>&1 && echo "mineru OK"

echo "==> 首次转换会下载模型（约数 GB），可预跑验证："
echo "    mineru -p <你的.pdf> -o /tmp/m_test --output-format markdown"

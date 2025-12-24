<div align="center">

<div style="margin: 20px 0;">
  <img src="./assets/logo_KRAG.png" width="120" height="120" alt="Knowledge Graph RAG Logo" style="border-radius: 20px; box-shadow: 0 8px 32px rgba(0, 217, 255, 0.3);">
</div>

# 🚀 Knowledge Graph RAG

**Enhanced LightRAG with Production-Ready Features**

<div align="center">
  <div style="width: 100%; height: 2px; margin: 20px 0; background: linear-gradient(90deg, transparent, #00d9ff, transparent);"></div>
</div>

<div align="center">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 15px; padding: 25px; text-align: center;">
    <p>
      <a href='https://arxiv.org/abs/2410.05779'><img src='https://img.shields.io/badge/📄arXiv-2410.05779-ff6b6b?style=for-the-badge&logo=arxiv&logoColor=white&labelColor=1a1a2e'></a>
      <a href='https://github.com/HKUDS/LightRAG'><img src='https://img.shields.io/badge/🔗Original-Project-00d9ff?style=for-the-badge&logo=github&logoColor=white&labelColor=1a1a2e'></a>
    </p>
    <p>
      <img src="https://img.shields.io/badge/🐍Python-3.10+-4ecdc4?style=for-the-badge&logo=python&logoColor=white&labelColor=1a1a2e">
      <a href="https://pypi.org/project/lightrag-hku/"><img src="https://img.shields.io/pypi/v/lightrag-hku.svg?style=for-the-badge&logo=pypi&logoColor=white&labelColor=1a1a2e&color=ff6b6b"></a>
    </p>
    <p>
      <img src="https://img.shields.io/badge/📝License-MIT-4ecdc4?style=for-the-badge&logoColor=white&labelColor=1a1a2e">
    </p>
  </div>
</div>

</div>

---

## ⚠️ Repository Notice

**This repository is a fork and enhancement of [LightRAG](https://github.com/HKUDS/LightRAG)**, originally developed by the HKUDS (Hong Kong University Data Science Lab).

This fork maintains all original LightRAG functionality while adding significant production-ready enhancements for document management, storage, and deployment.

### What's New in This Fork

This fork includes the following improvements and new features:

- **🔐 MinIO Integration**: Complete document storage solution with MinIO object storage, presigned URLs, and secure document access
- **📄 Enhanced Document API**: Advanced document management with page number extraction, clickable citations, and hyperlink support
- **🎯 Reranking Improvements**: Comprehensive reranking functionality for better retrieval accuracy
- **💬 Chatbot Widget**: Embeddable chatbot widget for external websites and applications
- **🐳 Infrastructure Enhancements**: Docker Compose configurations, nginx integration, and improved deployment options
- **🔄 Migration Utilities**: Tools for migrating existing document storage to MinIO
- **🎨 WebUI Enhancements**: Improved document management interface, better citation display, and enhanced user experience
- **⚡ Core Improvements**: Enhanced error handling, better performance, and improved extensibility

### Attribution

This project is based on the excellent work of the HKUDS team. All original LightRAG functionality remains intact, with additional features and improvements layered on top. For the original implementation, please visit: [https://github.com/HKUDS/LightRAG](https://github.com/HKUDS/LightRAG)

---

## 📖 Overview

**LightRAG** is a Retrieval-Augmented Generation (RAG) framework that combines knowledge graphs with vector similarity search. This fork maintains all original LightRAG features while adding significant enhancements for production use.

**Key Features:**
- 🐳 **Docker-First Deployment**: Complete containerized setup with MinIO for document storage
- 📊 **Comprehensive Storage Options**: Support for PostgreSQL, Neo4j, MongoDB, Redis, and more
- 🎨 **Modern Web UI**: React-based interface for document management and graph visualization
- 🔍 **Advanced Retrieval**: Multiple query modes (local, global, hybrid, mix) with reranking support
- 📚 **Document Management**: Full document lifecycle management with status tracking and processing pipelines

---

## 🚀 Quick Start

### Docker Setup (Recommended)

1. **Clone the repository:**
```bash
git clone https://github.com/nevilshah235/knowledge_graph_rag.git
cd knowledge_graph_rag
```

2. **Configure environment variables:**
```bash
cp env.example .env
# Edit .env with your API keys and model configurations
```

3. **Start the services:**
```bash
docker-compose up -d
```

4. **Access the services:**
- **Web UI**: http://localhost:9621
- **API Documentation**: http://localhost:9621/docs
- **MinIO Console**: http://localhost:9001 (default: minioadmin/minioadmin)

### Local Installation

1. **Create and activate virtual environment:**
```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
```

2. **Install the package:**
```bash
pip install -e ".[api]"
```

3. **Build the frontend:**
```bash
cd lightrag_webui
bun install --frozen-lockfile
bun run build
cd ..
```

4. **Configure and start:**
```bash
cp env.example .env
# Edit .env with your configurations
lightrag-server
```

---

## 📚 Documentation

### Core Features

- **Document Management**: Upload, process, and manage documents through the Web UI or API
- **Knowledge Graph**: Automatic entity and relationship extraction from documents
- **Query Modes**: Multiple retrieval modes (local, global, hybrid, mix, naive)
- **Storage Backends**: Support for various storage backends (PostgreSQL, Neo4j, MongoDB, Redis, etc.)
- **Reranking**: Enhanced retrieval accuracy with reranking support

### API Endpoints

- **Document Management**: `/api/documents/*` - Upload, scan, view, and manage documents
- **Query**: `/api/query` - Query the knowledge graph with various modes
- **Graph Visualization**: `/api/graph/*` - Access and visualize the knowledge graph

For detailed API documentation, visit http://localhost:9621/docs when the server is running.

### MinIO Configuration

MinIO is automatically configured in Docker. To customize settings, add to your `.env`:

```bash
MINIO_ENDPOINT=minio:9000  # Use 'minio' hostname in Docker
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=lightrag-documents
MINIO_SECURE=false
MINIO_PRESIGNED_URL_EXPIRY=3600
```

---

## 🛠️ Development

### Project Structure

```
knowledge_graph_rag/
├── lightrag/              # Core LightRAG package
│   ├── api/              # API server and routes
│   ├── kg/               # Knowledge graph storage implementations
│   ├── llm/              # LLM provider implementations
│   └── ...
├── lightrag_webui/       # React-based Web UI
├── examples/             # Example scripts
├── tests/                # Test suite
└── docker-compose.yml    # Docker Compose configuration
```

### Running Tests

```bash
# Run all tests
python -m pytest tests

# Run with integration tests
python -m pytest tests --run-integration
```

### Code Style

```bash
# Lint code
ruff check .

# Format code
ruff format .
```

---

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🤝 Acknowledgments

This repository is based on the excellent [LightRAG](https://github.com/HKUDS/LightRAG) framework developed by the HKUDS (Hong Kong University Data Science Lab). We're grateful to the original authors and contributors for their groundbreaking work in RAG systems.

---

## 📖 Citation

If you use LightRAG in your research, please cite the original paper:

```bibtex
@article{guo2024lightrag,
  title={LightRAG: Simple and Fast Retrieval-Augmented Generation},
  author={Zirui Guo and Lianghao Xia and Yanhua Yu and Tu Ao and Chao Huang},
  year={2024},
  eprint={2410.05779},
  archivePrefix={arXiv},
  primaryClass={cs.IR}
}
```

---

<div align="center">
  <div style="width: 100%; max-width: 600px; margin: 20px auto; padding: 20px; background: linear-gradient(135deg, rgba(0, 217, 255, 0.1) 0%, rgba(0, 217, 255, 0.05) 100%); border-radius: 15px; border: 1px solid rgba(0, 217, 255, 0.2);">
    <div style="display: flex; justify-content: center; align-items: center; gap: 15px;">
      <span style="font-size: 24px;">⭐</span>
      <span style="color: #00d9ff; font-size: 18px;">Thank you for visiting Knowledge Graph RAG!</span>
      <span style="font-size: 24px;">⭐</span>
    </div>
  </div>
</div>

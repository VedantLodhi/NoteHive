import React from "react";
import "../css/About.css";

const About = () => {
  return (
    <div className="about-container">
      <div className="about-header">
        <h1>About NoteHive</h1>
        <p>
          An AI-powered knowledge workspace for document intelligence, semantic search, and grounded conversations.
        </p>
      </div>
      <div className="about-content">
        <p>
          NoteHive combines modern note-taking with AI-powered knowledge retrieval, allowing users to transform documents into searchable, interactive knowledge.
          <br />
          <br />
          Upload PDFs and DOCX files, explore concepts through a visual Knowledge Graph, and interact with your documents using contextual AI conversations powered by Retrieval-Augmented Generation (RAG).
        </p>

        <div className="features">
          <h2>Highlights</h2>
          <ul>
            <li>AI-powered document ingestion and processing</li>
            <li>Semantic search with vector embeddings</li>
            <li>Retrieval-Augmented Generation (RAG) pipeline</li>
            <li>Interactive Knowledge Graph visualization</li>
            <li>Real-time grounded document conversations</li>
            <li>Secure authentication and personalized workspaces</li>
            <li>Responsive experience across desktop and mobile</li>
            <li>Notes, quizzes, AI workspace, and learning tools in one platform</li>
          </ul>
        </div>

        <p>
          Built with React, Node.js, Express.js, MongoDB, and Gemini AI, NoteHive is designed to help learners transform static documents into intelligent, searchable knowledge systems while maintaining a clean and distraction-free experience.
        </p>
      </div>

      <div className="about-footer">
        <p>
          Created by <strong>Vedant Lodhi</strong>
        </p>
        <p>&copy; 2026 NoteHive</p>
      </div>
    </div>
  );
};

export default About;

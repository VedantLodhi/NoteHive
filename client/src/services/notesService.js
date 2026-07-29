import API from "../api";

export const getNotes = async () => {
  const { data } = await API.get("/notes");
  return data;
};

export const getNoteById = async (id) => {
  const { data } = await API.get(`/notes/${id}`);
  return data;
};

export const createNote = async (noteData) => {
  const { data } = await API.post("/notes", noteData);
  return data;
};

export const updateNote = async (id, noteData) => {
  const { data } = await API.put(`/notes/${id}`, noteData);
  return data;
};

export const deleteNote = async (id) => {
  const { data } = await API.delete(`/notes/${id}`);
  return data;
};

export const getCategories = async () => {
  const { data } = await API.get("/categories");
  return data;
};

export const getNotesByCategory = async (categoryId) => {
  const { data } = await API.get(`/notes/${categoryId}/notes`);
  return data;
};

export const uploadNoteFile = async (formData) => {
  const { data } = await API.post("/upload-note", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return data;
};

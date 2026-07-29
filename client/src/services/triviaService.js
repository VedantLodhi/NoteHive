import API from "../api";

export const generateTrivia = async (topic, difficulty, numQuestions) => {
  const { data } = await API.post("/generateTrivia", { topic, difficulty, numQuestions });
  return data;
};

export const getLeaderboard = async () => {
  const { data } = await API.get("/leaderboard/getLeaderboard");
  return data;
};

export const saveLeaderboard = async (scoreData) => {
  const { data } = await API.post("/leaderboard/saveLeaderboard", scoreData);
  return data;
};
